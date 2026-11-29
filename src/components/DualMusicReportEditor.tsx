// src/components/DualMusicReportEditor.tsx
import React, { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { exportDualMp3, renderScore, resolveRhythmPreset, fetchRenderedScore, fetchCachedExportState, DualStemVolumes } from '../services/musicGenService';
import { StemMixer } from './StemMixer';
import { useMp3Export } from '../hooks/useMp3Export';
import { readCachedTaskId, writeCachedTaskId } from '../utils/musicExportCache';
import { readCachedScorePages, writeCachedScorePages } from '../utils/musicScoreCache';
import { BEAT_PRESETS } from '../utils/beatPresets';
import { useMusicGenPresets, presetForBeat } from '../hooks/useMusicGenPresets';
import { transposeMusicXML } from '../utils/musicXmlTranspose';
import { KEY_CENTERS, MELODY_PATTERNS, GENRES, BRAINWAVE_FREQUENCIES, NATURE_SOUNDS, timeSignatureForMelody } from '../config/musicCreativeConstants';
import { CompositionParamsForm, DUAL_INSTRUMENT_FIELDS } from './CompositionParamsForm';
import MidiDownloadButton from './MidiDownloadButton';
import { useCompositionUiMode } from '../hooks/useCompositionUiMode';
import CompositionUiModeToggle from './CompositionUiModeToggle';
import { downloadXml as triggerXmlDownload } from '../utils/downloadXml';
import { prefixDualPartName, resolveDualPartAssignments } from '../utils/dualPartMapping';

// 可選樂器列表與 MIDI program number 對照 (General MIDI)
const INSTRUMENTS = [
    { value: 'piano', label: '鋼琴', midiProgram: 1 },
    { value: 'guitar', label: '吉他', midiProgram: 25 },
    { value: 'bass', label: '貝斯', midiProgram: 33 },
    { value: 'violin', label: '小提琴', midiProgram: 41 },
    { value: 'flute', label: '長笛', midiProgram: 74 },
    { value: 'saxophone', label: '薩克斯風', midiProgram: 66 },
    { value: 'cello', label: '大提琴', midiProgram: 43 },
    { value: 'electric guitar', label: '電吉他', midiProgram: 28 },
    { value: 'vocals', label: '人聲', midiProgram: 53 },
];

const getInstrumentLabel = (key: string) => {
    const inst = INSTRUMENTS.find(i => i.value === key);
    return inst?.label || key;
};

// 預設樂器設定

const getInstrumentMidiProgram = (key: string): number => {
    const inst = INSTRUMENTS.find(i => i.value === key);
    return inst?.midiProgram || 1; // 預設鋼琴
};

// 可以連結的音符類型（八分音符及更短）
const BEAMABLE_TYPES = ['eighth', '16th', '32nd', '64th'];

// 自動添加 beam 連結到 MusicXML
function addAutoBeamToMusicXML(musicXML: string, timeSignature: string = '4/4'): string {
    const parser = new DOMParser();
    const serializer = new XMLSerializer();
    const xmlDoc = parser.parseFromString(musicXML, 'text/xml');

    // 解析拍號
    const [beatsPerMeasure] = timeSignature.split('/').map(Number);
    // 根據拍號決定分組：4/4 每 2 拍一組，3/4 每 1 拍一組
    const beatsPerGroup = beatsPerMeasure === 3 ? 1 : 2;

    const parts = xmlDoc.getElementsByTagName('part');

    for (let p = 0; p < parts.length; p++) {
        const part = parts[p];
        const partId = part.getAttribute('id') || '';

        // 跳過打擊樂聲部
        if (partId.toLowerCase().includes('drum')) continue;

        const measures = part.getElementsByTagName('measure');

        for (let m = 0; m < measures.length; m++) {
            const measure = measures[m];
            let divisions = 1;

            // 取得 divisions
            const divisionsElem = measure.getElementsByTagName('divisions')[0];
            if (divisionsElem) {
                divisions = parseInt(divisionsElem.textContent || '1');
            }

            // 計算每組的 duration 單位
            const durationPerBeat = divisions;
            const durationPerGroup = durationPerBeat * beatsPerGroup;

            // 收集小節內的音符
            interface NoteInfo {
                element: Element;
                type: string;
                duration: number;
                positionInMeasure: number;
                isChord: boolean;
                isRest: boolean;
            }

            const notes: NoteInfo[] = [];
            let currentPosition = 0;

            const children = measure.children;
            for (let c = 0; c < children.length; c++) {
                const child = children[c];

                if (child.tagName === 'note') {
                    const typeElem = child.getElementsByTagName('type')[0];
                    const durationElem = child.getElementsByTagName('duration')[0];
                    const isChord = child.getElementsByTagName('chord').length > 0;
                    const isRest = child.getElementsByTagName('rest').length > 0;

                    const noteType = typeElem?.textContent || 'quarter';
                    const duration = durationElem ? parseInt(durationElem.textContent || '1') : divisions;

                    // 移除現有的 beam 元素
                    const existingBeams = child.getElementsByTagName('beam');
                    while (existingBeams.length > 0) {
                        existingBeams[0].parentNode?.removeChild(existingBeams[0]);
                    }

                    notes.push({
                        element: child,
                        type: noteType,
                        duration,
                        positionInMeasure: isChord ? currentPosition : currentPosition,
                        isChord,
                        isRest,
                    });

                    if (!isChord) {
                        currentPosition += duration;
                    }
                } else if (child.tagName === 'forward') {
                    const durationElem = child.getElementsByTagName('duration')[0];
                    if (durationElem) {
                        currentPosition += parseInt(durationElem.textContent || '0');
                    }
                } else if (child.tagName === 'backup') {
                    const durationElem = child.getElementsByTagName('duration')[0];
                    if (durationElem) {
                        currentPosition -= parseInt(durationElem.textContent || '0');
                    }
                }
            }

            // 將音符按群組分類並添加 beam
            const beamableNotes = notes.filter(n =>
                !n.isRest && BEAMABLE_TYPES.includes(n.type)
            );

            // 按位置分組
            const groups: NoteInfo[][] = [];
            let currentGroup: NoteInfo[] = [];
            let currentGroupStart = 0;

            for (const note of beamableNotes) {
                const noteGroup = Math.floor(note.positionInMeasure / durationPerGroup);

                if (currentGroup.length === 0) {
                    currentGroupStart = noteGroup;
                    currentGroup.push(note);
                } else if (noteGroup === currentGroupStart) {
                    currentGroup.push(note);
                } else {
                    if (currentGroup.length > 1) {
                        groups.push(currentGroup);
                    }
                    currentGroup = [note];
                    currentGroupStart = noteGroup;
                }
            }

            if (currentGroup.length > 1) {
                groups.push(currentGroup);
            }

            // 為每個群組添加 beam
            for (const group of groups) {
                for (let i = 0; i < group.length; i++) {
                    const note = group[i];
                    const beamElem = xmlDoc.createElement('beam');
                    beamElem.setAttribute('number', '1');

                    if (i === 0) {
                        beamElem.textContent = 'begin';
                    } else if (i === group.length - 1) {
                        beamElem.textContent = 'end';
                    } else {
                        beamElem.textContent = 'continue';
                    }

                    // 找到 stem 元素後插入，或者在 type 後插入
                    const stemElem = note.element.getElementsByTagName('stem')[0];
                    const typeElem = note.element.getElementsByTagName('type')[0];

                    if (stemElem) {
                        stemElem.parentNode?.insertBefore(beamElem, stemElem.nextSibling);
                    } else if (typeElem) {
                        typeElem.parentNode?.insertBefore(beamElem, typeElem.nextSibling);
                    } else {
                        note.element.appendChild(beamElem);
                    }
                }
            }
        }
    }

    return serializer.serializeToString(xmlDoc);
}

export interface DualMusicReportParams {
    title?: string;
    bpm?: number;
    /** @deprecated 拍號由 `melodyPattern` 決定；保留僅為讀取舊報告，不再使用。 */
    time_signature?: string;
    first_p1?: string;
    first_p2?: string;
    first_p3?: string;
    second_p1?: string;
    second_p2?: string;
    second_p3?: string;
    first_volume?: number;  // 第一演奏者總音量 0-100
    second_volume?: number; // 第二演奏者總音量 0-100
    drum_volume?: number;   // 鼓聲音量 0-100
    beat?: string; // 節奏預設 ID
    accompaniment?: 'replace' | 'layer' | 'off';
    auto_beam?: boolean; // 自動連結音符
    // 創意平台欄位（顯示用，不可編輯）
    musicType?: string;
    recordingTime?: number;
    keyCenter?: string;
    keyType?: string;
    melodyPattern?: number;
    remapMelody?: boolean;
    genre?: string;
    brainwaveFrequency?: number | null;
    natureSound?: string;
}

interface DualMusicReportEditorProps {
    musicXML: string;
    initialParams: DualMusicReportParams;
    onParamsChange?: (params: DualMusicReportParams) => void;
    brainData?: { first: any; second: any };
    /** Stable per-report identifier (the history record's id) used to reuse
     * a previously-completed MP3 export across page refreshes instead of
     * resynthesizing from scratch. See src/utils/musicExportCache.ts. */
    cacheKey?: string;
}

// 套用參數到 MusicXML
function applyParamsToMusicXML(musicXML: string, params: DualMusicReportParams): string {
    const parser = new DOMParser();
    const serializer = new XMLSerializer();
    const xmlDoc = parser.parseFromString(musicXML, 'text/xml');

    // 更新標題
    if (params.title) {
        const titleElems = xmlDoc.getElementsByTagName('movement-title');
        if (titleElems.length > 0) {
            titleElems[0].textContent = params.title;
        }
    }

    // 更新 BPM
    if (params.bpm && params.bpm > 0) {
        const perMinuteElems = xmlDoc.getElementsByTagName('per-minute');
        if (perMinuteElems.length > 0) {
            perMinuteElems[0].textContent = params.bpm.toString();
        }
        const soundElems = xmlDoc.getElementsByTagName('sound');
        if (soundElems.length > 0) {
            soundElems[0].setAttribute('tempo', params.bpm.toString());
        }
    }

    // 拍號刻意不覆寫：樂譜的拍號由上游依 `melody` 決定，本地再改一次只會讓
    // 畫面與音檔對不起來（音檔那端會忽略前端送的 time_signature）。

    // 更新樂器 MIDI program (影響播放音色) 和音量
    const firstVolume = params.first_volume ?? 80;
    const secondVolume = params.second_volume ?? 80;
    const scoreParts = xmlDoc.getElementsByTagName('score-part');
    const assignments = resolveDualPartAssignments(
        Array.from(scoreParts, scorePart => scorePart.getAttribute('id') || '')
    );

    for (let i = 0; i < scoreParts.length; i++) {
        const assignment = assignments[i];
        if (!assignment) continue;
        const instrument = params[assignment.instrumentKey];
        const volume = assignment.volumeKey === 'first_volume' ? firstVolume : secondVolume;
        const scorePart = scoreParts[i];

        if (instrument) {
            const midiPrograms = scorePart.getElementsByTagName('midi-program');
            if (midiPrograms.length > 0) {
                midiPrograms[0].textContent = getInstrumentMidiProgram(instrument).toString();
            }
            // 更新樂器名稱（第一行顯示）。人稱前綴只加在 part-name，不改 part id。
            const partNames = scorePart.getElementsByTagName('part-name');
            if (partNames.length > 0) {
                partNames[0].textContent = prefixDualPartName(
                    scorePart.getAttribute('id'),
                    getInstrumentLabel(instrument),
                );
            }
            // 更新樂器縮寫（後續行顯示）
            const partAbbrevs = scorePart.getElementsByTagName('part-abbreviation');
            if (partAbbrevs.length > 0) {
                partAbbrevs[0].textContent = getInstrumentLabel(instrument);
            }
            // 更新 instrument-name（某些軟體使用）
            const instrumentNames = scorePart.getElementsByTagName('instrument-name');
            if (instrumentNames.length > 0) {
                instrumentNames[0].textContent = getInstrumentLabel(instrument);
            }
        }

        // 更新音量（midi-volume 0-127 對應 0-100）
        const midiVolume = Math.round((volume / 100) * 127);
        const midiInstruments = scorePart.getElementsByTagName('midi-instrument');
        if (midiInstruments.length > 0) {
            const midiInstrument = midiInstruments[0];
            let volumeElem = midiInstrument.getElementsByTagName('volume')[0];
            if (!volumeElem) {
                volumeElem = xmlDoc.createElement('volume');
                midiInstrument.appendChild(volumeElem);
            }
            volumeElem.textContent = midiVolume.toString();
        }
    }

    // ── 音中心轉調 ────────────────────────────────────────
    if (params.keyCenter && params.keyType) {
        transposeMusicXML(xmlDoc, params.keyCenter, params.keyType);
    }

    return serializer.serializeToString(xmlDoc);
}

const DualMusicReportEditor: React.FC<DualMusicReportEditorProps> = ({
    musicXML,
    initialParams,
    onParamsChange,
    brainData,
    cacheKey,
}) => {
    const [uiMode, setUiMode] = useCompositionUiMode();
    // 當前生效的參數
    const [appliedParams, setAppliedParams] = useState<DualMusicReportParams>(initialParams);
    // 編輯中的參數
    const [editParams, setEditParams] = useState<DualMusicReportParams>(initialParams);
    // 是否處於編輯模式
    const [isEditing, setIsEditing] = useState(false);
    // 樂譜 Modal
    const [scoreOpen, setScoreOpen] = useState(false);


    // Stable refs so doExport (called inside the hook) sees current values
    const appliedParamsRef = useRef<DualMusicReportParams>(initialParams);
    appliedParamsRef.current = appliedParams;
    const editedRef = useRef(false);
    const brainDataRef = useRef(brainData);
    brainDataRef.current = brainData;

    const canGenerateMp3 = !!brainData;

    const { exportState, setExportState, stemVolumes, isMixerExporting, runMixerExport, runSilentExport } =
        useMp3Export<DualStemVolumes>({
            canGenerate: canGenerateMp3,
            doExport: async (config, signal) => {
                const params = appliedParamsRef.current;
                const bd = brainDataRef.current;
                if (!bd) return;

                // The page-load call (no mixer config) is the one a refresh
                // repeats every time — try to reuse whatever that same
                // report already generated instead of resynthesizing from
                // scratch. A mixer-triggered re-export always reflects a
                // deliberate change (new volumes/background), so it always
                // generates fresh.
                if (!config && cacheKey && !editedRef.current) {
                    const cachedTaskId = readCachedTaskId(cacheKey, params.remapMelody ?? false);
                    if (cachedTaskId) {
                        const cached = await fetchCachedExportState(cachedTaskId, signal);
                        if (signal?.aborted) return;
                        if (cached) {
                            setExportState(cached);
                            return;
                        }
                    }
                }

                const volumes = config?.volumes;
                const bwFreq  = config?.brainwaves?.[0];
                const bgSound = config?.backgrounds?.[0];
                const resolvedVolumes: DualStemVolumes = {
                    ...(volumes ?? {}) as DualStemVolumes,
                    brainwave:  bwFreq  ? (volumes?.[`brainwave_${bwFreq}`]  ?? -15) : ((volumes as any)?.brainwave  ?? -15),
                    background: bgSound ? (volumes?.[`background_${bgSound}`] ?? -15) : ((volumes as any)?.background ?? -15),
                };
                await exportDualMp3(
                    {
                        title:               params.title,
                        bpm:                 params.bpm,
                        melodyPattern:       params.melodyPattern,
                        remapMelody:         params.remapMelody,
                        first_p1:            params.first_p1,
                        first_p2:            params.first_p2,
                        first_p3:            params.first_p3,
                        second_p1:           params.second_p1,
                        second_p2:           params.second_p2,
                        second_p3:           params.second_p3,
                        beat:                params.beat,
                        accompaniment:       params.accompaniment,
                        firstBrainData:      bd.first,
                        secondBrainData:     bd.second,
                        musicType:           params.musicType,
                        recordingTime:       params.recordingTime,
                        keyCenter:           params.keyCenter,
                        keyType:             params.keyType,
                        genre:               params.genre,
                        brainwaveFrequency:  bwFreq != null ? Number(bwFreq) : params.brainwaveFrequency,
                        natureSound:         bgSound ?? params.natureSound,
                        stemVolumes:         resolvedVolumes,
                    },
                    (state) => {
                        if (signal?.aborted) return;
                        setExportState(state);
                        if (!config && cacheKey && !editedRef.current && state.status === 'completed' && state.taskId) {
                            writeCachedTaskId(cacheKey, state.taskId, params.remapMelody ?? false);
                        }
                    },
                    signal,
                );
            },
        });

    // 計算處理後的 MusicXML（僅旋律聲部；鼓聲部由伺服器端在 render-score 時注入）
    const processedXML = useMemo(() => {
        let xml = applyParamsToMusicXML(musicXML, appliedParams);
        // 自動連結音符（八分音符及更短）
        if (appliedParams.auto_beam) {
            xml = addAutoBeamToMusicXML(xml, timeSignatureForMelody(appliedParams.melodyPattern));
        }
        return xml;
    }, [musicXML, appliedParams]);

    // 伺服器端樂譜渲染（Verovio SVG）
    const [scorePages, setScorePages] = useState<string[] | null>(null);
    const [scoreLoading, setScoreLoading] = useState(false);
    const scoreAbortRef = useRef<AbortController | null>(null);

    // Ready = 樂譜已渲染，且（不需要 MP3，或 MP3 已完成且 URL 存在）
    const isReady = !!scorePages && (
        !canGenerateMp3 ||
        (exportState.status === 'completed' && !!exportState.downloadUrl)
    );



    // 工具列：下載 MusicXML
    const xmlDownloadInProgressRef = useRef(false);
    const downloadXml = useCallback(async () => {
        if (xmlDownloadInProgressRef.current) return;
        xmlDownloadInProgressRef.current = true;
        try {
            await triggerXmlDownload({
                taskId: exportState.taskId,
                fallbackXml: processedXML,
                applyParams: xml => applyParamsToMusicXML(xml, appliedParams),
                fileName: `${appliedParams.title || 'music'}.xml`,
            });
        } finally {
            xmlDownloadInProgressRef.current = false;
        }
    }, [processedXML, appliedParams, exportState.taskId]);

    useEffect(() => {
        scoreAbortRef.current?.abort();
        const controller = new AbortController();
        scoreAbortRef.current = controller;
        setScoreLoading(true);
        const timer = setTimeout(async () => {
            try {
                // A task's rendered score is immutable — if this is the same
                // task a page-load export cache-hit already reused (see
                // musicExportCache.ts), the render-score round trip below is
                // exactly as redundant as resynthesizing the MP3 was.
                const cachedPages = exportState.taskId ? readCachedScorePages(exportState.taskId) : undefined;
                if (cachedPages) {
                    setScorePages(cachedPages);
                    return;
                }

                const beatPreset = resolveRhythmPreset(appliedParams.beat, timeSignatureForMelody(appliedParams.melodyPattern));
                // Prefer the score the server actually rendered. With an
                // accompaniment preset the sounding p2/p3 are not the upstream
                // ones, so drawing the upstream copy would show notes that are
                // never played and hide the ones that are.
                const rendered = exportState.taskId
                    ? await fetchRenderedScore(exportState.taskId)
                    : null;
                if (controller.signal.aborted) return;
                const pages = await renderScore(rendered ?? processedXML,
                    { pageWidth: 2800, beatPreset, measuresPerSystem: 3 }, controller.signal);
                if (controller.signal.aborted) return;
                setScorePages(pages);
                if (exportState.taskId && rendered) writeCachedScorePages(exportState.taskId, pages);
            } catch (err: any) {
                if (!controller.signal.aborted && err?.name !== 'AbortError') setScorePages(null);
            } finally {
                setScoreLoading(false);
            }
        }, 800);
        return () => {
            clearTimeout(timer);
            controller.abort();
            setScoreLoading(false);
        };
        // Re-render once the task id arrives: only then can the server-rendered
        // score be fetched. time_signature is gone — the metre follows melody.
    }, [processedXML, appliedParams.beat, appliedParams.melodyPattern, exportState.taskId]);

    // 工具列：列印 Verovio SVG 頁面
    const printSvgScore = useCallback(() => {
        if (!scorePages?.length) return;
        const win = window.open('', '_blank', 'width=800,height=600');
        if (!win) return;
        const svgContent = scorePages.map(svg => `<div style="margin-bottom:8px">${svg}</div>`).join('');
        win.document.write(`<!DOCTYPE html><html><head>
            <meta charset="UTF-8"><title>${appliedParams.title || 'music'}</title>
            <style>
                @page { size:A4; margin:15mm }
                body { margin:0; padding:10mm; background:white }
                svg { width:100% !important; height:auto !important; display:block }
                @media print { body { padding:0 } }
            </style></head><body>${svgContent}
            <script>window.onload=function(){setTimeout(function(){window.print();window.close();},400)}</script>
        </body></html>`);
        win.document.close();
    }, [scorePages, appliedParams.title]);

    // 根據拍號過濾可用的節奏預設
    const musicGenPresets = useMusicGenPresets();


    // 取得節奏預設名稱
    const getBeatPresetName = (beatId: string | undefined) => {
        if (!beatId || beatId === 'none') return '無';
        const preset = BEAT_PRESETS.find(b => b.id === beatId);
        return preset ? preset.name : '無';
    };

    // 處理參數變更
    const handleParamChange = useCallback((field: keyof DualMusicReportParams, value: string | number | boolean) => {
        setEditParams(prev => ({ ...prev, [field]: value }));
    }, []);

    // 套用變更
    const handleApply = useCallback(() => {
        const remapChanged = (editParams.remapMelody ?? false) !== (appliedParams.remapMelody ?? false);
        editedRef.current = true;
        appliedParamsRef.current = editParams;
        setAppliedParams(editParams);
        setIsEditing(false);
        onParamsChange?.(editParams);
        if (remapChanged && canGenerateMp3) {
            setExportState({ status: 'idle' });
            setScorePages(null);
            runSilentExport();
        }
    }, [editParams, appliedParams.remapMelody, onParamsChange, canGenerateMp3, setExportState, runSilentExport]);

    // 取消編輯
    const handleCancel = useCallback(() => {
        setEditParams(appliedParams);
        setIsEditing(false);
    }, [appliedParams]);

    // 進入編輯模式
    const handleStartEdit = useCallback(() => {
        setEditParams(appliedParams);
        setIsEditing(true);
    }, [appliedParams]);

    useEffect(() => {
        if (uiMode === 'simple' && isEditing) handleCancel();
    }, [uiMode, isEditing, handleCancel]);


    return (
        <div className="p-4">
            {appliedParams.remapMelody && (
                <p className="alert alert-info text-sm mb-3">旋律重新對應僅套用於生成結果；原始分析預覽及下載的 MusicXML 不包含此變更。若生成樂譜無法取得，畫面會顯示原始預覽。</p>
            )}
            {/* 設定資訊區塊 */}
            <div className="mb-6 p-4 bg-base-200 rounded-lg">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <h3 className="font-semibold">生成設定</h3>
                    <div className="flex items-center gap-2">
                    <CompositionUiModeToggle mode={uiMode} onChange={setUiMode} />
                    {uiMode === 'advanced' && !isEditing && (
                        <button
                            onClick={handleStartEdit}
                            className="btn btn-ghost btn-sm gap-1"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                                <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10" />
                            </svg>
                            編輯設定
                        </button>
                    )}
                    </div>
                </div>

                {uiMode === 'advanced' && isEditing ? (
                    /* 編輯模式 */
                    <div className="space-y-4">
                        {/* 作曲參數：與分析前使用同一個元件，確保兩邊提供一樣的選項
                            與一樣的相容性規則。重新產生樂譜的成本低，所以分析後也能改。

                            音量／腦波背景頻率／自然音效不在這裡設定——生成完成後畫面
                            下方的混音器已經涵蓋，這裡再放一份只會變成兩份會漂移的設定。

                            節奏（beat）只能透過曲風或「自訂」設定，不再開放獨立覆寫：
                            過去 editParams.beat 可以被下面這個獨立選單直接改掉、卻不影響
                            曲風欄位，兩者一旦不同步就會出現「顯示的曲風」與「實際節奏」
                            對不起來的回報。 */}
                        <CompositionParamsForm
                            value={editParams}
                            onChange={(next) => {
                                const typed = next as DualMusicReportParams;
                                // 曲風／節奏一變，舊的伴奏方式可能已經不適用（甚至該
                                // 節奏根本不支援伴奏）——回到預設，避免殘留上一個節奏
                                // 的伴奏設定悄悄套用到新節奏上。
                                setEditParams(prev => (
                                    typed.beat !== prev.beat
                                        ? { ...typed, accompaniment: 'replace' }
                                        : typed
                                ));
                            }}
                            variant="compact"
                            instrumentFields={DUAL_INSTRUMENT_FIELDS}
                            showVoicePack={false}
                            basicTabExtra={
                                <div className="form-control">
                                    <label className="label cursor-pointer justify-start gap-3 py-1">
                                        <input
                                            type="checkbox"
                                            className="checkbox checkbox-sm checkbox-primary"
                                            checked={editParams.auto_beam ?? false}
                                            onChange={(e) => handleParamChange('auto_beam', e.target.checked)}
                                        />
                                        <span className="label-text">自動連結音符</span>
                                        <span className="label-text-alt text-base-content/50">（八分音符及更短的音符會自動以橫線連結）</span>
                                    </label>
                                </div>
                            }
                            musicTabExtra={
                                // 伴奏模式：只有含伴奏 pattern 的節奏才有作用，其餘 preset
                                // 送了也不會生效（API 會在 warnings 回報），所以不顯示。
                                presetForBeat(musicGenPresets, editParams.beat)?.hasAccompaniment ? (
                                    <div className="form-control">
                                        <label className="label py-1">
                                            <span className="label-text text-xs">伴奏方式</span>
                                        </label>
                                        <select
                                            className="select select-bordered select-sm w-full md:w-1/2"
                                            aria-label="伴奏方式"
                                            value={editParams.accompaniment ?? 'replace'}
                                            onChange={(e) => handleParamChange('accompaniment', e.target.value)}
                                        >
                                            <option value="replace">取代中低音部（建議）</option>
                                            <option value="layer">疊加在原聲部之上</option>
                                            <option value="off">不使用伴奏</option>
                                        </select>
                                        <label className="label py-1">
                                            <span className="label-text-alt text-base-content/50">
                                                這類樂風的律動來自留白，「疊加」會把空隙填滿而蓋掉樂風感。
                                            </span>
                                        </label>
                                    </div>
                                ) : undefined
                            }
                        />

                        {/* 按鈕 */}
                        <div className="flex justify-end gap-2 mt-4">
                            <button onClick={handleCancel} className="btn btn-ghost btn-sm">
                                取消
                            </button>
                            <button onClick={handleApply} className="btn btn-primary btn-sm">
                                確認套用
                            </button>
                        </div>
                    </div>
                ) : (
                    /* 顯示模式 */
                    <>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                            <div>
                                <span className="text-base-content/60">標題：</span>
                                <span className="font-medium">{appliedParams.title || '未命名的樂譜'}</span>
                            </div>
                            <div>
                                <span className="text-base-content/60">速度：</span>
                                <span className="font-medium">{appliedParams.bpm || 60} BPM</span>
                            </div>
                            <div>
                                <span className="text-base-content/60">拍號：</span>
                                <span className="font-medium">{timeSignatureForMelody(appliedParams.melodyPattern)}</span>
                            </div>
                        </div>
                        <div className="divider my-3"></div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                            <div>
                                <span className="font-medium text-primary">第一演奏者：</span>
                                <span className="ml-2">
                                    {getInstrumentLabel(appliedParams.first_p1 || 'flute')} / {getInstrumentLabel(appliedParams.first_p2 || 'piano')} / {getInstrumentLabel(appliedParams.first_p3 || 'cello')}
                                </span>
                            </div>
                            <div>
                                <span className="font-medium text-secondary">第二演奏者：</span>
                                <span className="ml-2">
                                    {getInstrumentLabel(appliedParams.second_p1 || 'violin')}
                                </span>
                            </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-3 text-sm">
                            <div>
                                <span className="text-base-content/60">節奏：</span>
                                <span className="font-medium ml-2">
                                    {getBeatPresetName(appliedParams.beat)}
                                </span>
                            </div>
                            <div>
                                <span className="text-base-content/60">自動連結：</span>
                                <span className="font-medium ml-2">
                                    {appliedParams.auto_beam ? '開啟' : '關閉'}
                                </span>
                            </div>
                        </div>
                        {/* 創意平台參數（僅在有相關參數時顯示） */}
                        {appliedParams.musicType && (
                            <>
                                <div className="divider my-3 text-xs text-base-content/50">創意平台參數</div>
                                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                                    <div>
                                        <span className="text-base-content/60">音樂類型：</span>
                                        <span className="font-medium">
                                            {appliedParams.musicType === 'emotion' ? '情緒音樂' : '心靈音樂'}
                                        </span>
                                    </div>
                                    {appliedParams.recordingTime != null && (
                                        <div>
                                            <span className="text-base-content/60">紀錄時間：</span>
                                            <span className="font-medium">{appliedParams.recordingTime} 分鐘</span>
                                        </div>
                                    )}
                                    {appliedParams.keyCenter && (
                                        <div>
                                            <span className="text-base-content/60">音中心：</span>
                                            <span className="font-medium">
                                                {(() => {
                                                    const isMinor = appliedParams.keyType === 'minor';
                                                    const keys = isMinor ? KEY_CENTERS.minor : KEY_CENTERS.major;
                                                    const found = [...keys].find(k => k.value === appliedParams.keyCenter);
                                                    return found?.label || `${appliedParams.keyCenter} ${isMinor ? '小調' : '大調'}`;
                                                })()}
                                            </span>
                                        </div>
                                    )}
                                    {appliedParams.melodyPattern != null && (
                                        <div>
                                            <span className="text-base-content/60">主旋律：</span>
                                            <span className="font-medium">
                                                {(() => {
                                                    const pattern = MELODY_PATTERNS.find(m => m.id === appliedParams.melodyPattern);
                                                    return pattern
                                                        ? `主旋律 ${pattern.id}（${pattern.timeSignature}）`
                                                        : `主旋律 ${appliedParams.melodyPattern}`;
                                                })()}
                                            </span>
                                        </div>
                                    )}
                                    {appliedParams.genre && (
                                        <div>
                                            <span className="text-base-content/60">曲風：</span>
                                            <span className="font-medium">
                                                {(() => {
                                                    const g = GENRES.find(g => g.id === appliedParams.genre);
                                                    return g ? `${g.nameZh}（${g.nameEn}）` : appliedParams.genre;
                                                })()}
                                            </span>
                                        </div>
                                    )}
                                    {/* 腦波背景頻率／自然音效不在此重複顯示——下方混音器
                                        隨時看得到目前值，這裡再列一份只會兩邊不同步。 */}
                                </div>
                            </>
                        )}
                    </>
                )}
            </div>

            {/* 樂譜顯示 */}
            <div className="w-full border border-base-300 rounded-lg bg-white">
                {/* ── 統一 Loading 畫面：樂譜和 MP3 都就緒前顯示 ── */}
                {!isReady && (
                    <div className="flex flex-col items-center justify-center gap-4 py-16 text-base-content/60">
                        <span className="loading loading-spinner loading-lg text-primary"></span>
                        <div className="flex flex-col items-center gap-1 text-sm">
                            <div className="flex items-center gap-2">
                                {scorePages
                                    ? <span className="text-success">✓ 樂譜已渲染</span>
                                    : <><span className="loading loading-dots loading-xs"></span><span>渲染樂譜中…</span></>
                                }
                            </div>
                            {canGenerateMp3 && (
                                <div className="flex items-center gap-2">
                                    {exportState.status === 'completed'
                                        ? <span className="text-success">✓ MP3 已合成</span>
                                        : exportState.status === 'failed'
                                            ? <>
                                                <span className="text-error">✗ MP3 合成失敗：{exportState.error}</span>
                                                <button className="btn btn-outline btn-error btn-xs"
                                                    onClick={() => { setExportState({ status: 'idle' }); runSilentExport(); }}>
                                                    重試
                                                </button>
                                              </>
                                            : <><span className="loading loading-dots loading-xs"></span>
                                              <span>{exportState.status === 'pending' ? '建立合成任務…' : '合成 MP3 中（約 30–60 秒）…'}</span></>
                                    }
                                </div>
                            )}
                        </div>
                    </div>
                )}
                {/* ── 就緒後顯示完整內容 ── */}
                {isReady && (<div className="w-full">
                    {/* 工具列 */}
                    <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-base-300 bg-base-100">
                        {/* 播放交由下方混音器負責。這裡曾另有一組播放/停止，
                            走的是 <audio> 播放最終 MP3，與混音器的 Web Audio 各自
                            獨立——同一頁兩個播放鍵、彼此不同步，按了哪個會有聲音
                            並不明顯。 */}
                        <div className="divider divider-horizontal mx-0"></div>

                        {/* XML 下載 */}
                        <button className="btn btn-outline btn-sm gap-1" onClick={downloadXml} title="下載 MusicXML">
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4"><path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3" /></svg>
                            XML
                        </button>

                        {/* 音樂下載（MP3） */}
                        {exportState.downloadUrl ? (
                            <a href={exportState.downloadUrl} download className="btn btn-outline btn-sm gap-1" title="下載 MP3">
                                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4"><path strokeLinecap="round" strokeLinejoin="round" d="M9 9l10.5-3m0 6.553v3.75a2.25 2.25 0 01-1.632 2.163l-1.32.377a1.803 1.803 0 11-.99-3.467l2.31-.66a2.25 2.25 0 001.632-2.163zm0 0V2.25L9 5.25v10.303m0 0v3.75a2.25 2.25 0 01-1.632 2.163l-1.32.377a1.803 1.803 0 01-.99-3.467l2.31-.66A2.25 2.25 0 009 15.553z" /></svg>
                                音樂下載
                            </a>
                        ) : (
                            <button
                                className="btn btn-outline btn-sm gap-1"
                                onClick={() => runSilentExport()}
                                disabled={!canGenerateMp3 || isMixerExporting}
                                title={canGenerateMp3 ? '生成並下載 MP3' : '需要腦波資料才能生成 MP3'}
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4"><path strokeLinecap="round" strokeLinejoin="round" d="M9 9l10.5-3m0 6.553v3.75a2.25 2.25 0 01-1.632 2.163l-1.32.377a1.803 1.803 0 11-.99-3.467l2.31-.66a2.25 2.25 0 001.632-2.163zm0 0V2.25L9 5.25v10.303m0 0v3.75a2.25 2.25 0 01-1.632 2.163l-1.32.377a1.803 1.803 0 01-.99-3.467l2.31-.66A2.25 2.25 0 009 15.553z" /></svg>
                                音樂下載
                            </button>
                        )}

                        <MidiDownloadButton
                            midiUrl={exportState.midiUrl}
                            fallbackName={exportState.taskId ? `${exportState.taskId}.mid` : `${appliedParams.title || 'music'}.mid`}
                        />

                        {/* 查看樂譜 */}
                        <button className="btn btn-outline btn-sm gap-1" onClick={() => setScoreOpen(true)} disabled={!scorePages?.length} title="查看樂譜">
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4"><path strokeLinecap="round" strokeLinejoin="round" d="M9 9V4.5M9 9H4.5M9 9 3.75 3.75M9 15v4.5M9 15H4.5M9 15l-5.25 5.25M15 9h4.5M15 9V4.5M15 9l5.25-5.25M15 15h4.5M15 15v4.5m0-4.5 5.25 5.25" /></svg>
                            查看樂譜
                        </button>

                        {/* 列印 */}
                        <button className="btn btn-outline btn-sm gap-1" onClick={printSvgScore} disabled={!scorePages?.length} title="列印樂譜">
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4"><path strokeLinecap="round" strokeLinejoin="round" d="M6.72 13.829c-.24.03-.48.062-.72.096m.72-.096a42.415 42.415 0 0 1 10.56 0m-10.56 0L6.34 18m10.94-4.171c.24.03.48.062.72.096m-.72-.096L17.66 18m0 0 .229 2.523a1.125 1.125 0 0 1-1.12 1.227H7.231c-.662 0-1.18-.568-1.12-1.227L6.34 18m11.318 0h1.091A2.25 2.25 0 0 0 21 15.75V9.456c0-1.081-.768-2.015-1.837-2.175a48.055 48.055 0 0 0-1.913-.247M6.34 18H5.25A2.25 2.25 0 0 1 3 15.75V9.456c0-1.081.768-2.015 1.837-2.175a48.041 48.041 0 0 1 1.913-.247m10.5 0a48.536 48.536 0 0 0-10.5 0m10.5 0V3.375c0-.621-.504-1.125-1.125-1.125h-8.25c-.621 0-1.125.504-1.125 1.125v3.659M18 10.5h.008v.008H18V10.5Zm-3 0h.008v.008H15V10.5Z" /></svg>
                            列印
                        </button>

                        {/* 狀態 */}
                        <span className="text-xs text-base-content/50 ml-auto">
                            {scoreLoading ? '渲染中…' : exportState.status === 'completed' ? '✓ MP3 已就緒' : ''}
                        </span>
                    </div>

                </div>)}

                {/* 樂譜 Modal */}
                {scoreOpen && (
                    <div className="modal modal-open">
                        <div className="modal-box w-11/12 max-w-5xl flex flex-col" style={{ maxHeight: '90vh' }}>
                            <div className="flex items-center justify-between mb-3 shrink-0">
                                <h3 className="font-bold text-base">{appliedParams.title || '樂譜'}</h3>
                                <div className="flex items-center gap-2">
                                    <button className="btn btn-outline btn-xs gap-1" onClick={printSvgScore}>
                                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-3.5 h-3.5"><path strokeLinecap="round" strokeLinejoin="round" d="M6.72 13.829c-.24.03-.48.062-.72.096m.72-.096a42.415 42.415 0 0 1 10.56 0m-10.56 0L6.34 18m10.94-4.171c.24.03.48.062.72.096m-.72-.096L17.66 18m0 0 .229 2.523a1.125 1.125 0 0 1-1.12 1.227H7.231c-.662 0-1.18-.568-1.12-1.227L6.34 18m11.318 0h1.091A2.25 2.25 0 0 0 21 15.75V9.456c0-1.081-.768-2.015-1.837-2.175a48.055 48.055 0 0 0-1.913-.247M6.34 18H5.25A2.25 2.25 0 0 1 3 15.75V9.456c0-1.081.768-2.015 1.837-2.175a48.041 48.041 0 0 1 1.913-.247m10.5 0a48.536 48.536 0 0 0-10.5 0m10.5 0V3.375c0-.621-.504-1.125-1.125-1.125h-8.25c-.621 0-1.125.504-1.125 1.125v3.659M18 10.5h.008v.008H18V10.5Zm-3 0h.008v.008H15V10.5Z" /></svg>
                                        列印
                                    </button>
                                    <button className="btn btn-sm btn-circle btn-ghost" onClick={() => setScoreOpen(false)}>✕</button>
                                </div>
                            </div>
                            <div className="overflow-y-auto overflow-x-auto flex-1">
                                <style>{`
                                    .verovio-score svg {
                                        width: 100% !important;
                                        height: auto !important;
                                        display: block;
                                    }
                                `}</style>
                                {scorePages?.map((svg, i) => (
                                    <div key={i} className="verovio-score w-full"
                                         dangerouslySetInnerHTML={{ __html: svg }} />
                                ))}
                            </div>
                        </div>
                        <div className="modal-backdrop" onClick={() => setScoreOpen(false)} />
                    </div>
                )}
            </div>

            {/* 混音器（生成完成後顯示） */}
            {exportState.status === 'completed' && exportState.stemUrls && (
                <div className="mt-3 px-1">
                    <StemMixer
                        stemUrls={exportState.stemUrls}
                        instrumentLabels={{
                            first_p1:  `第一・${getInstrumentLabel(appliedParams.first_p1  ?? 'flute')}`,
                            first_p2:  `第一・${getInstrumentLabel(appliedParams.first_p2  ?? 'piano')}`,
                            first_p3:  `第一・${getInstrumentLabel(appliedParams.first_p3  ?? 'cello')}`,
                            second_p1: `第二人（協奏）・${getInstrumentLabel(appliedParams.second_p1 ?? 'violin')}`,
                            second_p2: `第二・${getInstrumentLabel(appliedParams.second_p2 ?? 'guitar')}`,
                            second_p3: `第二・${getInstrumentLabel(appliedParams.second_p3 ?? 'bass')}`,
                        }}
                        defaultVolumes={stemVolumes}
                        availableBrainwaves={BRAINWAVE_FREQUENCIES.map(b => ({
                            value: String(b.value),
                            label: `${b.label} ${b.description}`,
                        }))}
                        appliedBrainwave={
                            appliedParams.brainwaveFrequency != null
                                ? String(appliedParams.brainwaveFrequency) : null
                        }
                        appliedBackground={
                            appliedParams.natureSound && appliedParams.natureSound !== 'none'
                                ? appliedParams.natureSound : null
                        }
                        availableBackgrounds={NATURE_SOUNDS.map(n => ({
                            value: n.value,
                            label: n.label,
                        }))}
                        isExporting={isMixerExporting}
                        onDownload={config => {
                            setExportState({ status: 'idle' });
                            runMixerExport(config);
                        }}
                    />
                </div>
            )}

            {/* 重新生成按鈕（就緒後顯示在底部） */}
            {isReady && canGenerateMp3 && (
                <div className="mt-2 flex justify-end px-1">
                    <button
                        className="btn btn-ghost btn-xs text-base-content/40"
                        onClick={() => {
                            setExportState({ status: 'idle' });
                            setScorePages(null);
                            runSilentExport();
                        }}
                    >
                        重新生成
                    </button>
                </div>
            )}

            {/* 提示資訊 */}
            <div className="mt-4 p-3 bg-base-200 rounded-lg text-sm text-text-secondary">
                <p>
                    <strong>提示：</strong>如需完整的播放體驗，建議下載{' '}
                    <a
                        href="https://musescore.org/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="link link-primary"
                    >
                        MuseScore
                    </a>
                    {' '}等樂譜軟體，匯入上方下載的 MusicXML 檔案，即可獲得更佳的樂譜編輯與播放功能。
                </p>
            </div>
        </div>
    );
};

export default DualMusicReportEditor;
