import { render, screen } from '@testing-library/react';
import { post } from '../../services/api';
import { ApiError } from '../../services/api';
import {
  beverageTestAnalysis,
  musicTestAnalysis,
  perfumeTestAnalysis,
  petTestAnalysis,
  videoTestAnalysis,
  treasureAnalysis,
  perfumeAnalysis,
} from '../analysisMethods';
import { renderPerfumeReport, renderTreasureReport } from '../analysisRenderers';
import '../../analysis/plugins';
import { getPlugins } from '../../analysis/registry';
import sentiment from '../../__fixtures__/rails/sentiment.json';
import treasure from '../../__fixtures__/rails/treasure_stage1.json';
import perfume from '../../__fixtures__/rails/perfume_stage1.json';

jest.mock('highcharts', () => ({}));
const mockChartOptions: any[] = [];
jest.mock('highcharts-react-official', () => ({
  __esModule: true,
  default: (props: any) => { mockChartOptions.push(props.options); return null; },
}));
jest.mock('../../services/api', () => ({
  post: jest.fn(),
  ApiError: class ApiError extends Error {},
}));

const mockPost = post as jest.MockedFunction<typeof post>;
const files = [[{ sample: 'before' }], [{ sample: 'after' }]];

describe('Rails report contracts', () => {
  beforeEach(() => { mockPost.mockReset(); mockChartOptions.length = 0; });

  it.each([
    ['pet_test', petTestAnalysis],
    ['beverage_test', beverageTestAnalysis],
    ['perfume_test', perfumeTestAnalysis],
    ['music_test', musicTestAnalysis],
    ['video_test', videoTestAnalysis],
  ])('%s posts only the two brain data fields to sentiment', async (id, analyze) => {
    mockPost.mockResolvedValue(sentiment);
    await analyze(files);
    expect(mockPost).toHaveBeenCalledWith('/api/v1/analysis/sentiment', {
      beforeBrainData: files[0], afterBrainData: files[1],
    });
    const plugin = getPlugins().find(item => item.id === id);
    expect(plugin).toBeDefined();
    expect(() => render(plugin!.renderReport(sentiment))).not.toThrow();
    expect(screen.getByText(/前測平均: -1.042/)).toBeInTheDocument();
    expect(screen.getByText(/後測平均: 4/)).toBeInTheDocument();
  });

  it('renders an understandable message for malformed sentiment data', () => {
    const plugin = getPlugins().find(item => item.id === 'pet_test');
    expect(() => render(plugin!.renderReport({}))).not.toThrow();
    expect(screen.getByText('報告資料格式不符，請重新分析')).toBeInTheDocument();
  });

  it('treasure analysis returns stage1 only and renders its Rails fields', async () => {
    mockPost.mockResolvedValue(treasure);
    await expect(treasureAnalysis(files)).resolves.toEqual(treasure);
    expect(mockPost).toHaveBeenCalledTimes(1);
    expect(mockPost).toHaveBeenCalledWith('/api/v1/treasure/stage1', {
      beforeBrainData: files[0], afterBrainData: files[1],
    });
    render(renderTreasureReport(treasure));
    expect(screen.getByText(/12\.77/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /心靈精神/ })).toBeInTheDocument();
    expect(screen.getAllByText(/月光石/).length).toBeGreaterThan(0);
    expect(screen.getByText(/三品/)).toBeInTheDocument();
    expect(screen.getByText(/睡前超慢跑/)).toBeInTheDocument();
    expect(screen.queryByText(/見 PDF|Jo Malone/)).not.toBeInTheDocument();
    const chart = mockChartOptions[mockChartOptions.length - 1];
    expect(chart.series[0].data).toEqual(treasure.ea_before_timing_diagram.data.map((d: any) => d.score));
    expect(chart.series[1].data).toEqual(treasure.ea_after_timing_diagram.data.map((d: any) => d.score));
    expect(chart.series[0].data.every((v: unknown) => typeof v === 'number')).toBe(true);
  });

  it('treasure rejects a response without te_score', async () => {
    mockPost.mockResolvedValue({ te_comment: {} });
    await expect(treasureAnalysis(files)).rejects.toBeInstanceOf(ApiError);
  });

  it('perfume analysis returns stage1 only and renders all four areas', async () => {
    mockPost.mockResolvedValue(perfume);
    await expect(perfumeAnalysis(files)).resolves.toEqual(perfume);
    expect(mockPost).toHaveBeenCalledTimes(1);
    expect(mockPost).toHaveBeenCalledWith('/api/v1/perfume/stage1', {
      beforeBrainData: files[0], afterBrainData: files[1],
    });
    render(renderPerfumeReport(perfume));
    expect(screen.getAllByText(/檀香/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Jo Malone/).length).toBeGreaterThan(0);
    ['心靈精神', '博學技能', '人脈關係', '物質享受'].forEach(name =>
      expect(screen.getByRole('heading', { name: new RegExp(name) })).toBeInTheDocument());
    expect(screen.getByText(/睡前超慢跑/)).toBeInTheDocument();
  });

  it.each(['zhenbaoqi', 'qingxiangyi', 'pet_test', 'beverage_test', 'perfume_test', 'music_test', 'video_test'])(
    'executes and renders %s through the plugin registry', async id => {
      const plugin = getPlugins().find(item => item.id === id);
      expect(plugin).toBeDefined();
      mockPost.mockResolvedValue(id === 'zhenbaoqi' ? treasure : id === 'qingxiangyi' ? perfume : sentiment);
      const result = await plugin!.execute(files);
      expect(() => render(plugin!.renderReport(result))).not.toThrow();
    }
  );
});
