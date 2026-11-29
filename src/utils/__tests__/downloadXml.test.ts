import { resolveDownloadXml } from '../downloadXml';
import { fetchRenderedScore } from '../../services/musicGenService';

jest.mock('../../services/musicGenService', () => ({
    fetchRenderedScore: jest.fn(),
}));

const mockFetchRenderedScore = fetchRenderedScore as jest.MockedFunction<typeof fetchRenderedScore>;

describe('resolveDownloadXml', () => {
    beforeEach(() => mockFetchRenderedScore.mockReset());

    it('uses and processes a non-empty server score', async () => {
        mockFetchRenderedScore.mockResolvedValue('<score-partwise>server</score-partwise>');
        const applyParams = jest.fn((xml: string) => xml.replace('server', 'processed'));

        await expect(resolveDownloadXml({
            taskId: 'task-1', fallbackXml: '<score-partwise>fallback</score-partwise>', applyParams, fileName: 'music.xml',
        })).resolves.toBe('<score-partwise>processed</score-partwise>');
        expect(applyParams).toHaveBeenCalledWith('<score-partwise>server</score-partwise>');
    });

    it.each([
        ['malformed XML', '<score-partwise><unclosed></score-partwise>'],
        ['a non-MusicXML document', '<html><body>error</body></html>'],
    ])('falls back when the server score is %s', async (_label, serverScore) => {
        mockFetchRenderedScore.mockResolvedValue(serverScore);
        await expect(resolveDownloadXml({
            taskId: 'task-1', fallbackXml: '<fallback/>', applyParams: xml => xml, fileName: 'music.xml',
        })).resolves.toBe('<fallback/>');
    });

    it.each([
        ['null', null],
        ['empty', ''],
    ])('falls back when the server score is %s', async (_label, serverScore) => {
        mockFetchRenderedScore.mockResolvedValue(serverScore);
        await expect(resolveDownloadXml({
            taskId: 'task-1', fallbackXml: '<fallback/>', applyParams: xml => xml, fileName: 'music.xml',
        })).resolves.toBe('<fallback/>');
    });

    it('falls back when fetching or processing throws', async () => {
        mockFetchRenderedScore.mockRejectedValueOnce(new Error('network'));
        await expect(resolveDownloadXml({
            taskId: 'task-1', fallbackXml: '<fallback/>', applyParams: xml => xml, fileName: 'music.xml',
        })).resolves.toBe('<fallback/>');

        mockFetchRenderedScore.mockResolvedValueOnce('<server/>');
        await expect(resolveDownloadXml({
            taskId: 'task-1', fallbackXml: '<fallback/>', applyParams: () => { throw new Error('parse'); }, fileName: 'music.xml',
        })).resolves.toBe('<fallback/>');
    });

    it('does not fetch when there is no task id', async () => {
        await expect(resolveDownloadXml({
            taskId: undefined, fallbackXml: '<fallback/>', applyParams: xml => xml, fileName: 'music.xml',
        })).resolves.toBe('<fallback/>');
        expect(mockFetchRenderedScore).not.toHaveBeenCalled();
    });
});
