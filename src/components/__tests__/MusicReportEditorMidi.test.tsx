// The creative-platform result toolbar (single and dual) gains 「下載 MIDI」
// only after music-gen reports a midi_url. A null midi_url must leave the
// MP3 download in place and must not look like a failed generation.
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import MusicReportEditor from '../MusicReportEditor';
import DualMusicReportEditor from '../DualMusicReportEditor';
import { writeCachedScorePages } from '../../utils/musicScoreCache';
import { COMPOSITION_UI_MODE_STORAGE_KEY } from '../../hooks/useCompositionUiMode';

const mockExportMp3 = jest.fn();
const mockExportDualMp3 = jest.fn();
const mockRenderScore = jest.fn();
const mockFetchRenderedScore = jest.fn();
const mockFetchCachedExportState = jest.fn();

jest.mock('../../hooks/useMusicGenPresets', () => ({
    useMusicGenPresets: () => new Map(),
    presetForBeat: () => undefined,
    beatOptionLabel: (_: unknown, preset: { name?: string; id: string }) => preset.name ?? preset.id,
    beatCredit: () => undefined,
}));

jest.mock('../../hooks/useVoicePacks', () => ({
    useVoicePacks: () => [],
}));

jest.mock('../../services/musicGenService', () => ({
    exportMp3: (...args: unknown[]) => mockExportMp3(...args),
    exportDualMp3: (...args: unknown[]) => mockExportDualMp3(...args),
    fetchCachedExportState: (...args: unknown[]) => mockFetchCachedExportState(...args),
    renderScore: (...args: unknown[]) => mockRenderScore(...args),
    resolveRhythmPreset: jest.fn(() => undefined),
    fetchRenderedScore: (...args: unknown[]) => mockFetchRenderedScore(...args),
}));

const MINIMAL_MUSICXML = '<?xml version="1.0"?><score-partwise></score-partwise>';
const RAILS_BB_MUSICXML = `<?xml version="1.0"?><score-partwise><movement-title>Old</movement-title><part-list><score-part id="P1"><part-name>Piano</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list><part id="P1"><measure number="1"><attributes><key><fifths>-2</fifths></key><divisions>1</divisions></attributes><note><pitch><step>D</step><alter>1</alter><octave>5</octave></pitch><duration>1</duration><type>quarter</type><accidental>sharp</accidental></note></measure></part></score-partwise>`;
const SERVER_BB_MUSICXML = RAILS_BB_MUSICXML
    .replace('<step>D</step><alter>1</alter>', '<step>E</step><alter>-1</alter>')
    .replace('<accidental>sharp</accidental>', '<accidental>flat</accidental>');
const DUAL_FOUR_PART_MUSICXML = `<?xml version="1.0"?><score-partwise><movement-title>Old</movement-title><part-list>
<score-part id="P1"><part-name>Old 1</part-name><midi-instrument id="P1-I1"><midi-program>1</midi-program></midi-instrument></score-part>
<score-part id="P2"><part-name>Old 2</part-name><midi-instrument id="P2-I1"><midi-program>1</midi-program></midi-instrument></score-part>
<score-part id="P2_player"><part-name>Old 3</part-name><midi-instrument id="P2P-I1"><midi-program>1</midi-program></midi-instrument></score-part>
<score-part id="P3"><part-name>Old 4</part-name><midi-instrument id="P3-I1"><midi-program>1</midi-program></midi-instrument></score-part>
</part-list></score-partwise>`;

function readBlob(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsText(blob);
    });
}

function completeWith(midiUrl: string | undefined) {
    return async (_payload: unknown, onStatusChange: (state: Record<string, unknown>) => void) => {
        onStatusChange({
            status: 'completed',
            taskId: 'task-midi',
            downloadUrl: '/api/music-gen/api/v1/download/task-midi',
            ...(midiUrl ? { midiUrl } : {}),
        });
    };
}

describe('music result MIDI download', () => {
    afterEach(() => {
        (HTMLAnchorElement.prototype.click as jest.Mock & { mockRestore?: () => void }).mockRestore?.();
        delete (URL as any).createObjectURL;
        delete (URL as any).revokeObjectURL;
    });

    beforeEach(() => {
        localStorage.clear();
        mockExportMp3.mockReset();
        mockExportDualMp3.mockReset();
        mockRenderScore.mockReset();
        mockFetchRenderedScore.mockReset();
        mockFetchCachedExportState.mockReset();
        mockFetchCachedExportState.mockResolvedValue(null);
        mockFetchRenderedScore.mockResolvedValue(null);
        mockRenderScore.mockResolvedValue(['<svg></svg>']);
        writeCachedScorePages('task-midi', ['<svg>cached</svg>']);
    });

    it('keeps the dual report summary in simple mode and reveals editing in advanced mode', () => {
        localStorage.setItem(COMPOSITION_UI_MODE_STORAGE_KEY, 'simple');
        render(<DualMusicReportEditor musicXML={MINIMAL_MUSICXML} initialParams={{ title: '雙人設定' }} />);
        expect(screen.getByText('雙人設定')).toBeInTheDocument();
        expect(screen.queryByText('編輯設定')).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: '進階模式' }));
        expect(screen.getByText('編輯設定')).toBeInTheDocument();
    });

    it('places 下載 MIDI next to the MP3 download on the single-player report', async () => {
        mockExportMp3.mockImplementation(completeWith('/api/music-gen/api/v1/midi/task-midi'));

        render(
            <MusicReportEditor
                musicXML={MINIMAL_MUSICXML}
                initialParams={{ title: '腦波曲', genre: 'reggae', beat: 'reggae' }}
                brainData={{ before: {}, after: {} }}
                cacheKey="midi-single"
            />
        );

        const midi = await screen.findByRole('button', { name: '下載 MIDI' }, { timeout: 3000 });
        const mp3 = screen.getByRole('link', { name: '音樂下載' });
        // eslint-disable-next-line testing-library/no-node-access
        expect(midi.parentElement?.parentElement).toBe(mp3.parentElement);
        expect(screen.getAllByRole('button', { name: '下載 MIDI' })).toHaveLength(1);
        expect(mp3).toHaveAttribute('href', '/api/music-gen/api/v1/download/task-midi');
    });

    it('hides MIDI and keeps the completed MP3 when midi_url is null', async () => {
        mockExportMp3.mockImplementation(completeWith(undefined));

        render(
            <MusicReportEditor
                musicXML={MINIMAL_MUSICXML}
                initialParams={{ genre: 'reggae', beat: 'reggae' }}
                brainData={{ before: {}, after: {} }}
                cacheKey="midi-null"
            />
        );

        await screen.findByText('重新生成', {}, { timeout: 3000 });
        expect(screen.queryByRole('button', { name: '下載 MIDI' })).not.toBeInTheDocument();
        expect(screen.getByRole('link', { name: '音樂下載' })).toBeInTheDocument();
        expect(screen.getByText('✓ MP3 已就緒')).toBeInTheDocument();
    });

    it('a failed MIDI download does not take down the MP3', async () => {
        mockExportMp3.mockImplementation(completeWith('/api/music-gen/api/v1/midi/task-midi'));
        global.fetch = jest.fn().mockResolvedValue({
            ok: false,
            status: 404,
            headers: { get: () => null },
            blob: async () => new Blob(),
        }) as any;

        render(
            <MusicReportEditor
                musicXML={MINIMAL_MUSICXML}
                initialParams={{ genre: 'reggae', beat: 'reggae' }}
                brainData={{ before: {}, after: {} }}
                cacheKey="midi-error"
            />
        );

        const midi = await screen.findByRole('button', { name: '下載 MIDI' }, { timeout: 3000 });
        fireEvent.click(midi);

        expect(await screen.findByRole('alert')).toHaveTextContent('MIDI 尚未提供');
        expect(screen.getByRole('link', { name: '音樂下載' })).toHaveAttribute(
            'href',
            '/api/music-gen/api/v1/download/task-midi',
        );
        expect(screen.getByText('✓ MP3 已就緒')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: '下載 MIDI' })).toBeEnabled();
    });

    it('offers one MIDI file on the dual report, and hides it when midi_url is null', async () => {
        mockExportDualMp3.mockImplementation(completeWith('/api/music-gen/api/v1/midi/task-midi'));

        const { unmount } = render(
            <DualMusicReportEditor
                musicXML={MINIMAL_MUSICXML}
                initialParams={{ title: '雙人曲', genre: 'reggae', beat: 'reggae' }}
                brainData={{ first: {}, second: {} }}
                cacheKey="midi-dual"
            />
        );

        expect(await screen.findByRole('button', { name: '下載 MIDI' }, { timeout: 3000 })).toBeInTheDocument();
        expect(screen.getAllByRole('button', { name: '下載 MIDI' })).toHaveLength(1);
        expect(screen.getByRole('link', { name: '音樂下載' })).toBeInTheDocument();

        unmount();
        mockExportDualMp3.mockImplementation(completeWith(undefined));
        render(
            <DualMusicReportEditor
                musicXML={MINIMAL_MUSICXML}
                initialParams={{ genre: 'reggae', beat: 'reggae' }}
                brainData={{ first: {}, second: {} }}
                cacheKey="midi-dual-null"
            />
        );

        await screen.findByText('重新生成', {}, { timeout: 3000 });
        expect(screen.queryByRole('button', { name: '下載 MIDI' })).not.toBeInTheDocument();
        expect(screen.getByRole('link', { name: '音樂下載' })).toBeInTheDocument();
    });

    it('downloads the normalized server score with the edited title when a task id exists', async () => {
        mockExportMp3.mockImplementation(completeWith(undefined));
        mockFetchRenderedScore.mockResolvedValue(SERVER_BB_MUSICXML);
        const createObjectURL = jest.fn().mockReturnValue('blob:download');
        Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL });
        Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: jest.fn() });
        const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

        render(
            <MusicReportEditor
                musicXML={RAILS_BB_MUSICXML}
                initialParams={{ title: 'Bb report' }}
                brainData={{ before: {}, after: {} }}
            />
        );

        await screen.findByText('重新生成', {}, { timeout: 3000 });
        fireEvent.click(screen.getByRole('button', { name: 'XML' }));
        await waitFor(() => expect(createObjectURL).toHaveBeenCalled());
        const blob = createObjectURL.mock.calls[0][0] as Blob;
        const xml = await readBlob(blob);
        expect(xml).toContain('<step>E</step><alter>-1</alter>');
        expect(xml).toContain('<movement-title>Bb report</movement-title>');
        expect(click).toHaveBeenCalled();
        expect(mockFetchRenderedScore).toHaveBeenCalledWith('task-midi');
    });

    it('downloads processedXML unchanged when no task id exists', async () => {
        const createObjectURL = jest.fn().mockReturnValue('blob:download');
        Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL });
        Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: jest.fn() });
        jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
        render(<MusicReportEditor musicXML={RAILS_BB_MUSICXML} initialParams={{ title: 'Local report' }} />);

        await screen.findByRole('button', { name: 'XML' }, { timeout: 3000 });
        fireEvent.click(screen.getByRole('button', { name: 'XML' }));
        await waitFor(() => expect(createObjectURL).toHaveBeenCalled());
        const xml = await readBlob(createObjectURL.mock.calls[0][0] as Blob);
        expect(xml).toContain('<step>D</step><alter>1</alter>');
        expect(xml).toContain('<movement-title>Local report</movement-title>');
        expect(mockFetchRenderedScore).not.toHaveBeenCalled();
    });

    it('uses the normalized score in the dual report editor', async () => {
        mockExportDualMp3.mockImplementation(completeWith(undefined));
        mockFetchRenderedScore.mockResolvedValue(SERVER_BB_MUSICXML);
        const createObjectURL = jest.fn().mockReturnValue('blob:download');
        Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL });
        Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: jest.fn() });
        jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

        render(
            <DualMusicReportEditor
                musicXML={RAILS_BB_MUSICXML}
                initialParams={{ title: 'Dual Bb report' }}
                brainData={{ first: {}, second: {} }}
            />
        );

        await screen.findByText('重新生成', {}, { timeout: 3000 });
        fireEvent.click(screen.getByRole('button', { name: 'XML' }));
        await waitFor(() => expect(createObjectURL).toHaveBeenCalled());
        const xml = await readBlob(createObjectURL.mock.calls[0][0] as Blob);
        expect(xml).toContain('<step>E</step><alter>-1</alter>');
        expect(xml).toContain('<movement-title>Dual Bb report</movement-title>');
        expect(mockFetchRenderedScore).toHaveBeenCalledWith('task-midi');
    });

    it('assigns dual four-part score instruments and volumes by score-part id', async () => {
        const createObjectURL = jest.fn().mockReturnValue('blob:download');
        Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL });
        Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: jest.fn() });
        jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

        render(
            <DualMusicReportEditor
                musicXML={DUAL_FOUR_PART_MUSICXML}
                initialParams={{
                    first_p1: 'flute', first_p2: 'violin', first_p3: 'bass', second_p1: 'flute',
                    first_volume: 25, second_volume: 90,
                }}
            />
        );

        await screen.findByRole('button', { name: 'XML' }, { timeout: 3000 });
        fireEvent.click(screen.getByRole('button', { name: 'XML' }));
        await waitFor(() => expect(createObjectURL).toHaveBeenCalled());
        const xml = await readBlob(createObjectURL.mock.calls[0][0] as Blob);
        const doc = new DOMParser().parseFromString(xml, 'text/xml');
        // This is parsed XML, not the rendered Testing Library DOM.
        /* eslint-disable testing-library/no-node-access */
        const playerOneHigh = doc.querySelector('score-part[id="P1"]');
        const playerOneMid = doc.querySelector('score-part[id="P2"]');
        const playerTwoHigh = doc.querySelector('score-part[id="P2_player"]');
        const sharedBass = doc.querySelector('score-part[id="P3"]');

        expect([...doc.querySelectorAll('score-part')].map(el => el.getAttribute('id')))
            .toEqual(['P1', 'P2', 'P2_player', 'P3']);
        expect(playerOneHigh?.querySelector('part-name')?.textContent).toBe('第一人 長笛');
        expect(playerOneMid?.querySelector('part-name')?.textContent).toBe('第一人 小提琴');
        expect(playerTwoHigh?.querySelector('part-name')?.textContent).toBe('第二人 長笛');
        expect(playerTwoHigh?.querySelector('midi-program')?.textContent).toBe('74');
        expect(playerTwoHigh?.querySelector('volume')?.textContent).toBe('114');
        expect(sharedBass?.querySelector('part-name')?.textContent).toBe('第一人 貝斯');
        expect(sharedBass?.querySelector('midi-program')?.textContent).toBe('33');
        expect(sharedBass?.querySelector('volume')?.textContent).toBe('32');
        /* eslint-enable testing-library/no-node-access */
    });
});
