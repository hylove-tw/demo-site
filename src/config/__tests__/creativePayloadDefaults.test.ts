import { dualMusicAnalysisCreative, musicAnalysisCreative } from '../analysisMethods';
import { post } from '../../services/api';

jest.mock('../../services/api', () => ({ post: jest.fn() }));

const params = { title: '未命名的樂譜', bpm: 60, p1: 'flute', p2: 'piano', p3: 'cello' };
const before = [{ time: 1, value: 2 }];
const after = [{ time: 3, value: 4 }];

beforeEach(() => jest.clearAllMocks());

it('preserves the single creative API payload for untouched defaults', async () => {
  (post as jest.Mock).mockResolvedValue('<score/>');
  await musicAnalysisCreative([before, after], params);
  expect(post).toHaveBeenCalledWith('/api/v2/music', { music: {
    title: '未命名的樂譜', bpm: 60, genre: 'chacha', musicType: 'emotion', recordingTime: 5,
    keyCenter: 'C', keyType: 'major',
    instrument: { p1: '長笛', p2: '鋼琴', p3: '低音大提琴' },
    brainwaveFrequency: null, beforeBrainData: before,
  } });
});

it('preserves the dual creative API payload when only playerMode is selected', async () => {
  (post as jest.Mock).mockResolvedValue('<score/>');
  await dualMusicAnalysisCreative([before, after], { ...params, playerMode: 'dual' });
  expect(post).toHaveBeenCalledWith('/api/v1/dualmusic', {
    title: '未命名的樂譜', bpm: 60, time_signature: '4/4', genre: 'chacha', musicType: 'emotion',
    keyCenter: 'C', keyType: 'major', recordingTime: 5, brainwaveFrequency: null, natureSound: '',
    first_player: { instrument: { p1: 'piano', p2: 'piano', p3: 'piano' }, ...before },
    second_player: { instrument: { p1: 'piano', p2: 'piano', p3: 'piano' }, ...after },
  });
});
