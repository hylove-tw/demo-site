import React from 'react';
import Highcharts from 'highcharts';
import HighchartsReact from 'highcharts-react-official';
import MusicReportEditor, { MusicReportParams } from '../components/MusicReportEditor';
import DualMusicReportEditor, { DualMusicReportParams } from '../components/DualMusicReportEditor';
import { GENRE_BEAT_MAP, getCompatibleBeatTimeSignature } from '../config/musicCreativeConstants';
import { BEAT_PRESETS } from '../utils/beatPresets';

export interface MusicReportCustomParams {
    title?: string;
    bpm?: number;
    time_signature?: string;
    p1?: string;
    p2?: string;
    p3?: string;
    // 創意平台欄位
    musicType?: string;       // 'emotion' | 'spiritual'
    recordingTime?: number;   // 紀錄時間（分鐘）
    keyCenter?: string;       // 'C', 'G', 'F', ...
    keyType?: string;         // 'major' | 'minor'
    melodyPattern?: number;   // 1-9
    remapMelody?: boolean;
    genre?: string;           // 'waltz', 'soul', ...
    /** Rhythm-only styles (森巴/巴薩諾瓦) and manual overrides set this
     * explicitly and it can diverge from GENRE_BEAT_MAP[genre] — dropping it
     * here made the report silently re-derive the wrong preset by genre
     * alone (samba, borrowing chacha as its genre, showed up as "流行"). */
    beat?: string;
    brainwaveFrequency?: number | null;
    natureSound?: string;
}

/**
 * renderBrainWaveMusicReport:
 * 使用 MusicReportEditor 組件顯示可編輯的樂譜報告。
 * result 可以是純 MusicXML 字串，或由 musicAnalysisCreative 回傳的物件
 * { musicXML, _beforeBrainData, _afterBrainData }。
 */
export const renderBrainWaveMusicReport = (
    result: string | { musicXML: string; _beforeBrainData?: any; _afterBrainData?: any },
    customParams?: MusicReportCustomParams,
    reportKey?: string,
): React.ReactNode => {
    const musicXML = typeof result === 'string' ? result : result.musicXML;
    const brainData = typeof result === 'object' && result._beforeBrainData != null
        ? { before: result._beforeBrainData, after: result._afterBrainData }
        : undefined;

    const initialParams: MusicReportParams = {
        title: customParams?.title || '未命名的樂譜',
        bpm: customParams?.bpm || 60,
        time_signature: customParams?.time_signature || '4/4',
        p1: customParams?.p1 || 'piano',
        p2: customParams?.p2 || 'piano',
        p3: customParams?.p3 || 'piano',
        musicType: customParams?.musicType,
        recordingTime: customParams?.recordingTime,
        keyCenter: customParams?.keyCenter,
        keyType: customParams?.keyType,
        melodyPattern: customParams?.melodyPattern,
        remapMelody: customParams?.remapMelody,
        genre: customParams?.genre,
        // The style actually chosen (e.g. samba/bossa_nova, or a manual
        // override) — must win over any genre-based guess below.
        beat: customParams?.beat,
        brainwaveFrequency: customParams?.brainwaveFrequency,
        natureSound: customParams?.natureSound,
    };

    // 曲風自動映射節拍：若 genre 已設定但 beat 未設定，依 GENRE_BEAT_MAP 自動填入
    if (initialParams.genre && !initialParams.beat) {
        const beatId = GENRE_BEAT_MAP[initialParams.genre];
        if (beatId) {
            const beatPreset = BEAT_PRESETS.find(b => b.id === beatId);
            const compatTS = getCompatibleBeatTimeSignature(initialParams.time_signature || '4/4');
            if (beatPreset && compatTS && beatPreset.timeSignature === compatTS) {
                initialParams.beat = beatId;
            }
        }
    }

    // 若 beat 仍未設定，依拍號給預設值（與後端 resolveRhythmPreset 的 fallback 一致）
    if (!initialParams.beat) {
        initialParams.beat = (initialParams.time_signature || '4/4') === '3/4' ? 'waltz' : 'pop';
    }

    return (
        <MusicReportEditor
            musicXML={musicXML}
            initialParams={initialParams}
            brainData={brainData}
            cacheKey={reportKey}
        />
    );
};

/**
 * renderDualMusicReport:
 * 使用 DualMusicReportEditor 組件顯示可編輯的雙人樂譜報告（舊版，不含創意平台參數）
 */
export const renderDualMusicReport = (
    musicXML: string,
    customParams?: Record<string, any>
): React.ReactNode => {
    const initialParams: DualMusicReportParams = {
        title: customParams?.title || '未命名的樂譜',
        bpm: customParams?.bpm || 60,
        time_signature: customParams?.time_signature || '4/4',
        first_p1: customParams?.first_p1 || 'piano',
        first_p2: customParams?.first_p2 || 'piano',
        first_p3: customParams?.first_p3 || 'piano',
        second_p1: customParams?.second_p1 || 'piano',
        second_p2: customParams?.second_p2 || 'piano',
        second_p3: customParams?.second_p3 || 'piano',
    };

    return (
        <DualMusicReportEditor
            musicXML={musicXML}
            initialParams={initialParams}
        />
    );
};

/**
 * renderDualMusicReportCreative:
 * 使用 DualMusicReportEditor 組件顯示含創意平台參數的雙人樂譜報告。
 * result 可以是純 MusicXML 字串，或由 dualMusicAnalysisCreative 回傳的物件
 * { musicXML, _firstBrainData, _secondBrainData }。
 */
export const renderDualMusicReportCreative = (
    result: string | { musicXML: string; _firstBrainData?: any; _secondBrainData?: any },
    customParams?: Record<string, any>,
    reportKey?: string,
): React.ReactNode => {
    const musicXML = typeof result === 'string' ? result : result.musicXML;
    const brainData = typeof result === 'object' && result._firstBrainData != null
        ? { first: result._firstBrainData, second: result._secondBrainData }
        : undefined;

    const initialParams: DualMusicReportParams = {
        title: customParams?.title || '未命名的樂譜',
        bpm: customParams?.bpm || 60,
        time_signature: customParams?.time_signature || '4/4',
        first_p1: customParams?.first_p1 || 'flute',
        first_p2: customParams?.first_p2 || 'piano',
        first_p3: customParams?.first_p3 || 'cello',
        second_p1: customParams?.second_p1 || 'violin',
        second_p2: customParams?.second_p2 || 'guitar',
        second_p3: customParams?.second_p3 || 'bass',
        // 創意平台參數
        musicType: customParams?.musicType,
        recordingTime: customParams?.recordingTime,
        keyCenter: customParams?.keyCenter,
        keyType: customParams?.keyType,
        melodyPattern: customParams?.melodyPattern,
        remapMelody: customParams?.remapMelody,
        genre: customParams?.genre,
        beat: customParams?.beat,
        brainwaveFrequency: customParams?.brainwaveFrequency,
        natureSound: customParams?.natureSound,
    };

    // 曲風自動映射節拍：若 genre 已設定但 beat 未設定，依 GENRE_BEAT_MAP 自動填入
    if (initialParams.genre && !initialParams.beat) {
        const beatId = GENRE_BEAT_MAP[initialParams.genre];
        if (beatId) {
            const beatPreset = BEAT_PRESETS.find(b => b.id === beatId);
            const compatTS = getCompatibleBeatTimeSignature(initialParams.time_signature || '4/4');
            if (beatPreset && compatTS && beatPreset.timeSignature === compatTS) {
                initialParams.beat = beatId;
            }
        }
    }

    // 若 beat 仍未設定，依拍號給預設值
    if (!initialParams.beat) {
        initialParams.beat = (initialParams.time_signature || '4/4') === '3/4' ? 'waltz' : 'pop';
    }

    return (
        <DualMusicReportEditor
            musicXML={musicXML}
            initialParams={initialParams}
            brainData={brainData}
            cacheKey={reportKey}
        />
    );
};

export const renderHRReport = (result: any): React.ReactNode => {
    // 解構 result 中的主要欄位
    const {
        TEScore,
        TEScore_report,
        EM_report,
        sentimentBeforeAvg,
        sentimentAfterAvg,
        delta,
        theta,
        lowAlpha,
        highAlpha,
        lowBeta,
        highBeta,
        lowGamma,
        highGamma,
        ranking_report = [],
    } = result;

    return (
        <div className="p-4">

            {/* 總體分數區域 */}
            <div className="mb-4">
                <h3 className="text-xl font-semibold">總體職能評估 TE</h3>
                <p className="mt-2">
                    分數：<strong>{TEScore}</strong>
                </p>
                <p>{TEScore_report?.te_score_remark_tw}</p>
            </div>

            {/* 情緒報告區域 */}
            <div className="mb-4">
                <h3 className="text-xl font-semibold">情緒評估</h3>
                <p>
                    前測平均：<strong>{sentimentBeforeAvg}</strong>，後測平均：<strong>{sentimentAfterAvg}</strong>
                </p>
                <p>
                    分數：<strong>{EM_report?.score}</strong>
                </p>
                <p>{EM_report?.em_remark_tw}</p>
            </div>

            {/* 主要維度區域（delta、theta、lowAlpha...） */}
            <div className="mb-4">
                <h3 className="text-xl font-semibold">各維度簡要</h3>
                <table className="table w-full">
                    <thead>
                    <tr>
                        <th>維度</th>
                        <th>評分</th>
                        <th>備註</th>
                        <th>預測</th>
                    </tr>
                    </thead>
                    <tbody>
                    {/* 領導統御 */}
                    <tr>
                        <td>{delta?.title}</td>
                        <td>{delta?.comment}</td>
                        <td>{delta?.comment_remark_tw}</td>
                        <td>{delta?.predict}</td>
                    </tr>
                    {/* 創新發展 */}
                    <tr>
                        <td>{theta?.title}</td>
                        <td>{theta?.comment}</td>
                        <td>{theta?.comment_remark_tw}</td>
                        <td>{theta?.predict}</td>
                    </tr>
                    {/* 研發整合 */}
                    <tr>
                        <td>{lowAlpha?.title}</td>
                        <td>{lowAlpha?.comment}</td>
                        <td>{lowAlpha?.comment_remark_tw}</td>
                        <td>{lowAlpha?.predict}</td>
                    </tr>
                    {/* 人事行政 */}
                    <tr>
                        <td>{highAlpha?.title}</td>
                        <td>{highAlpha?.comment}</td>
                        <td>{highAlpha?.comment_remark_tw}</td>
                        <td>{highAlpha?.predict}</td>
                    </tr>
                    {/* 業務拓展 */}
                    <tr>
                        <td>{lowBeta?.title}</td>
                        <td>{lowBeta?.comment}</td>
                        <td>{lowBeta?.comment_remark_tw}</td>
                        <td>{lowBeta?.predict}</td>
                    </tr>
                    {/* 公關行銷 */}
                    <tr>
                        <td>{highBeta?.title}</td>
                        <td>{highBeta?.comment}</td>
                        <td>{highBeta?.comment_remark_tw}</td>
                        <td>{highBeta?.predict}</td>
                    </tr>
                    {/* 生產管理 */}
                    <tr>
                        <td>{lowGamma?.title}</td>
                        <td>{lowGamma?.comment}</td>
                        <td>{lowGamma?.comment_remark_tw}</td>
                        <td>{lowGamma?.predict}</td>
                    </tr>
                    {/* 任務執行 */}
                    <tr>
                        <td>{highGamma?.title}</td>
                        <td>{highGamma?.comment}</td>
                        <td>{highGamma?.comment_remark_tw}</td>
                        <td>{highGamma?.predict}</td>
                    </tr>
                    </tbody>
                </table>
            </div>

            {/* 排名報告區域 */}
            <div className="mb-4">
                <h3 className="text-xl font-semibold">排名報告（由高到低）</h3>
                <table className="table w-full">
                    <thead>
                    <tr>
                        <th>維度</th>
                        <th>評分</th>
                        <th>備註</th>
                        <th>預測</th>
                    </tr>
                    </thead>
                    <tbody>
                    {ranking_report.map((item: any, idx: number) => (
                        <tr key={idx}>
                            <td>{item.title}</td>
                            <td>{item.comment}</td>
                            <td>{item.comment_remark_tw}</td>
                            <td>{item.predict}</td>
                        </tr>
                    ))}
                    </tbody>
                </table>
            </div>

            {/* 附加：JSON 原始資料（除錯用） */}
            <details className="collapse border border-base-300 bg-base-100 rounded-box">
                <summary className="collapse-title text-sm font-medium">
                    顯示原始資料（除錯用）
                </summary>
                <div className="collapse-content">
          <pre className="whitespace-pre-wrap text-xs">
            {JSON.stringify(result, null, 2)}
          </pre>
                </div>
            </details>
        </div>
    );
};

export interface MindfulnessReportData {
    practiceType: string;
    practiceLevel: string;
    bodyMind: { comment: string; type: string };
    vitality: { comment: string; type: string };
    delta: { comment: string; type: string };
    theta: { comment: string; type: string };
    lowAlpha: { comment: string; type: string };
    highAlpha: { comment: string; type: string };
    lowBeta: { comment: string; type: string };
    highBeta: { comment: string; type: string };
    lowGamma: { comment: string; type: string };
    highGamma: { comment: string; type: string };
    en?: any; // 留作未來擴充
}

export const renderMindfulnessReport = (result: MindfulnessReportData): React.ReactNode => {
    // 將要渲染的區塊依序放在這裡
    const sections: Array<[string, { comment: string; type: string }]> = [
        ['身心狀態', result.bodyMind],
        ['元氣狀態', result.vitality],
        ['Delta 頻段', result.delta],
        ['Theta 頻段', result.theta],
        ['低 Alpha 頻段', result.lowAlpha],
        ['高 Alpha 頻段', result.highAlpha],
        ['低 Beta 頻段', result.lowBeta],
        ['高 Beta 頻段', result.highBeta],
        ['低 Gamma 頻段', result.lowGamma],
        ['高 Gamma 頻段', result.highGamma],
    ];

    return (
        <div className="p-6 space-y-6">
            {/* 報告標題 */}
            <h2 className="text-3xl font-bold">利養炁報告</h2>

            {/* 修行類型與等級 */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="card bg-base-100 shadow p-4">
                    <h3 className="text-lg font-semibold">修行類型</h3>
                    <p className="mt-2">{result.practiceType}</p>
                </div>
                <div className="card bg-base-100 shadow p-4">
                    <h3 className="text-lg font-semibold">修行等級</h3>
                    <p className="mt-2">{result.practiceLevel}</p>
                </div>
            </div>

            {/* 各頻段與身心／元氣詳細 */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {sections.map(([title, info]) => (
                    <div key={title} className="card bg-base-100 shadow p-4">
                        <h4 className="text-md font-medium mb-2">{title}</h4>
                        <p className="text-sm mb-1">{info.comment}</p>
                        <p className="text-xs text-gray-500">{info.type}</p>
                    </div>
                ))}
            </div>
        </div>
    );
};
export const renderPotentialReport = (result: any): React.ReactNode => {
    const fields = [
        result.delta,
        result.theta,
        result.lowAlpha,
        result.highAlpha,
        result.lowBeta,
        result.highBeta,
        result.lowGamma,
        result.highGamma,
    ];

    return (
        <div className="p-4 space-y-6">
            <h3 className="text-2xl font-bold mb-4">貞天賦報告</h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="card bg-base-100 shadow-md p-4">
                    <h4 className="text-lg font-semibold">情緒分析</h4>
                    <p className="text-sm">情緒前平均：{result.sentimentBeforeAvg}</p>
                    <p className="text-sm">情緒後平均：{result.sentimentAfterAvg}</p>
                    <p className="text-sm font-medium">情緒評語：{result.EM_report.em_remark_tw}</p>
                </div>

                <div className="card bg-base-100 shadow-md p-4">
                    <h4 className="text-lg font-semibold">總能量 TE</h4>
                    <p className="text-sm">分數：{result.TEScore}</p>
                    <p className="text-sm font-medium">評語：{result.TEScore_report.te_score_remark_tw}</p>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {fields.map((field, idx) => (
                    <div key={idx} className="card bg-base-100 shadow p-4">
                        <h5 className="font-bold text-lg">{field.title} ({field.comment})</h5>
                        <p className="text-sm">{field.comment_remark_tw}</p>
                        <p className="text-xs text-gray-500">潛能預測：{field.predict} - {field.predit_remark_tw}</p>
                    </div>
                ))}
            </div>

            <div className="card bg-base-100 shadow-md p-4 mt-6">
                <h4 className="text-lg font-semibold mb-2">能力排名（強到弱）</h4>
                <ol className="list-decimal list-inside space-y-1">
                    {result.ranking_report.map((item: any, idx: number) => (
                        <li key={idx}>
                            <span className="font-semibold">{item.title} ({item.comment})：</span>
                            {item.comment_remark_tw}
                        </li>
                    ))}
                </ol>
            </div>
        </div>
    );
};
export const renderEmotionReport = (result: any): React.ReactNode => {
    const beforeData = result?.sentimentBefore?.data;
    const afterData = result?.sentimentAfter?.data;
    if (!Array.isArray(beforeData) || !Array.isArray(afterData)) {
        return <div className="p-4">報告資料格式不符，請重新分析</div>;
    }
    const beforeScores = beforeData.map((d: any) => d.score);
    const afterScores = afterData.map((d: any) => d.score);
    const categories = beforeData.map((_: any, i: number) => `T ${i + 1}`);

    const options: Highcharts.Options = {
        chart: {
            type: 'column',
        },
        title: {
            text: '易 Motion 情緒指數前後測比較圖',
        },
        xAxis: {
            categories,
            title: {text: '測試樣本'},
        },
        yAxis: {
            min: -5,
            max: 5,
            title: {
                text: '情緒指數',
            },
            plotLines: [
                {
                    value: result.sentimentBefore.sentimentAvg,
                    color: '#f87171',
                    width: 1,
                    dashStyle: 'ShortDash',
                    label: {
                        text: `前測平均: ${result.sentimentBefore.sentimentAvg}`,
                        align: 'right',
                        style: {color: '#f87171'},
                    },
                },
                {
                    value: result.sentimentAfter.sentimentAvg,
                    color: '#60a5fa',
                    width: 1,
                    dashStyle: 'ShortDash',
                    label: {
                        text: `後測平均: ${result.sentimentAfter.sentimentAvg}`,
                        align: 'right',
                        style: {color: '#60a5fa'},
                    },
                },
            ],
        },
        tooltip: {
            shared: true,
            valueSuffix: '',
        },
        plotOptions: {
            column: {
                grouping: true,
                shadow: false,
            },
        },
        series: [
            {
                name: result.sentimentBefore.name,
                data: beforeScores,
                type: 'column',
                color: '#f87171',
            },
            {
                name: result.sentimentAfter.name,
                data: afterScores,
                type: 'column',
                color: '#60a5fa',
            },
        ],
    };

    return (
        <div className="p-4">
            <h3 className="text-xl font-semibold mb-4">易 Motion 報告</h3>
            <p>前測平均: {result.sentimentBefore.sentimentAvg}</p>
            <p>後測平均: {result.sentimentAfter.sentimentAvg}</p>
            <HighchartsReact highcharts={Highcharts} options={options}/>
        </div>
    );
};

export interface MineralReportData {
    delta: string;
    theta: string;
    lowAlpha: string;
    highAlpha: string;
    lowBeta: string;
    highBeta: string;
    lowGamma: string;
    highGamma: string;
}

type TimingDatum = { score: number };
type TimingDiagram = { data?: TimingDatum[] } | TimingDatum[] | undefined;

const timingValues = (diagram: TimingDiagram): number[] => {
    const data = Array.isArray(diagram) ? diagram : diagram?.data;
    return Array.isArray(data) ? data.map(item => item.score) : [];
};

const EmotionTimingChart: React.FC<{ before: TimingDiagram; after: TimingDiagram }> = ({ before, after }) => {
    const beforeScores = timingValues(before);
    const afterScores = timingValues(after);
    if (!beforeScores.length && !afterScores.length) return null;
    const categories = Array.from({ length: Math.max(beforeScores.length, afterScores.length) }, (_, index) => `T${index + 1}`);
    const options: Highcharts.Options = {
        chart: { type: 'line' }, title: { text: '' },
        xAxis: { categories },
        series: [
            { name: '前測', data: beforeScores, type: 'line' },
            { name: '後測', data: afterScores, type: 'line' },
        ],
    };
    return <div className="card p-4"><h4 className="mb-2">情緒前後測時序圖</h4><HighchartsReact highcharts={Highcharts} options={options} /></div>;
};

const teAreas = [
    ['te1', '心靈精神'], ['te2', '博學技能'], ['te3', '人脈關係'], ['te4', '物質享受'],
] as const;

const ReportSummary: React.FC<{ result: any }> = ({ result }) => (
    <>
        <div className="grid grid-cols-3 gap-4">
            <div className="card p-4">前測情緒平均 (EA0): {result?.ea0 ?? '-'}</div>
            <div className="card p-4">後測情緒平均 (EA1): {result?.ea1 ?? '-'}</div>
            <div className="card p-4">修行品階: {result?.me_score ?? '-'}</div>
        </div>
        {result?.te_comment?.ea && <div className="card p-4"><h4 className="font-semibold">生活建議</h4><p>{result.te_comment.ea}</p></div>}
    </>
);

export const renderTreasureReport = (result: any): React.ReactNode => (
    <div className="p-6 space-y-6">
        <h2 className="text-3xl font-bold">珍寶炁報告</h2>
        <div className="grid grid-cols-2 gap-4">
            {teAreas.map(([key, name], index) => (
                <div key={key} className="card bg-base-100 shadow p-4">
                    <h4 className="font-semibold">TE{index + 1} {name}</h4>
                    <p>分數：{result?.te_score?.[key] ?? '-'}</p>
                    <p>推薦結晶體：{result?.te_comment?.[key] ?? '-'}</p>
                </div>
            ))}
        </div>
        <ReportSummary result={result} />
        <EmotionTimingChart before={result?.ea_before_timing_diagram} after={result?.ea_after_timing_diagram} />
    </div>
);

export const renderPerfumeReport = (result: any): React.ReactNode => (
    <div className="p-6 space-y-6">
        <h2 className="text-3xl font-bold">情香意報告</h2>
        <div className="grid grid-cols-2 gap-4">
            {teAreas.map(([key, name], index) => {
                const recommendation = result?.te_comment?.[key];
                return (
                    <div key={key} className="card bg-base-100 shadow p-4">
                        <h4 className="font-semibold">TE{index + 1} {name}</h4>
                        <p>分數：{result?.te_score?.[key] ?? '-'}</p>
                        <p>中調香氛：{Array.isArray(recommendation?.fragrances) ? recommendation.fragrances.join('、') : '-'}</p>
                        <p>推薦市售香氛：{Array.isArray(recommendation?.brands) ? recommendation.brands.join('、') : '-'}</p>
                    </div>
                );
            })}
        </div>
        <ReportSummary result={result} />
        <EmotionTimingChart before={result?.ea_before_timing_diagram} after={result?.ea_after_timing_diagram} />
    </div>
);
