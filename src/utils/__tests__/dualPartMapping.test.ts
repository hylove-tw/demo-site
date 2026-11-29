import { dualPlayerLabelForPartId, prefixDualPartName, resolveDualPartAssignments } from '../dualPartMapping';

describe('resolveDualPartAssignments', () => {
    it('maps the expected four ids in their normal order', () => {
        expect(resolveDualPartAssignments(['P1', 'P2', 'P2_player', 'P3'])).toEqual([
            { instrumentKey: 'first_p1', volumeKey: 'first_volume' },
            { instrumentKey: 'first_p2', volumeKey: 'first_volume' },
            { instrumentKey: 'second_p1', volumeKey: 'second_volume' },
            { instrumentKey: 'first_p3', volumeKey: 'first_volume' },
        ]);
    });

    it('maps the expected ids independently of document order', () => {
        expect(resolveDualPartAssignments(['P3', 'P2_player', 'P1', 'P2'])).toEqual([
            { instrumentKey: 'first_p3', volumeKey: 'first_volume' },
            { instrumentKey: 'second_p1', volumeKey: 'second_volume' },
            { instrumentKey: 'first_p1', volumeKey: 'first_volume' },
            { instrumentKey: 'first_p2', volumeKey: 'first_volume' },
        ]);
    });

    it('uses positional assignments for unexpected ids and legacy part counts', () => {
        expect(resolveDualPartAssignments(['P1', 'P2', 'P4'])).toEqual([
            { instrumentKey: 'first_p1', volumeKey: 'first_volume' },
            { instrumentKey: 'first_p2', volumeKey: 'first_volume' },
            { instrumentKey: 'first_p3', volumeKey: 'first_volume' },
        ]);
        expect(resolveDualPartAssignments(['a', 'b', 'c', 'd', 'e', 'f'])).toEqual([
            { instrumentKey: 'first_p1', volumeKey: 'first_volume' },
            { instrumentKey: 'first_p2', volumeKey: 'first_volume' },
            { instrumentKey: 'first_p3', volumeKey: 'first_volume' },
            { instrumentKey: 'second_p1', volumeKey: 'second_volume' },
            { instrumentKey: 'second_p2', volumeKey: 'second_volume' },
            { instrumentKey: 'second_p3', volumeKey: 'second_volume' },
        ]);
    });

    it('uses positional assignments when expected ids are duplicated', () => {
        expect(resolveDualPartAssignments(['P1', 'P2', 'P2_player', 'P2_player'])).toEqual([
            { instrumentKey: 'first_p1', volumeKey: 'first_volume' },
            { instrumentKey: 'first_p2', volumeKey: 'first_volume' },
            { instrumentKey: 'first_p3', volumeKey: 'first_volume' },
            { instrumentKey: 'second_p1', volumeKey: 'second_volume' },
        ]);
    });

    it('maps music-gen accompaniment layouts (replace and layer) by id', () => {
        expect(resolveDualPartAssignments(['P1', 'P2_player', 'accomp_mid', 'accomp_low'])).toEqual([
            { instrumentKey: 'first_p1', volumeKey: 'first_volume' },
            { instrumentKey: 'second_p1', volumeKey: 'second_volume' },
            { instrumentKey: 'first_p2', volumeKey: 'first_volume' },
            { instrumentKey: 'first_p3', volumeKey: 'first_volume' },
        ]);
        expect(resolveDualPartAssignments(['P1', 'P2', 'P2_player', 'P3', 'accomp_mid', 'accomp_low'])
            .map(a => a.instrumentKey)).toEqual(['first_p1', 'first_p2', 'second_p1', 'first_p3', 'first_p2', 'first_p3']);
    });

    it('does not treat an accompaniment layout without both melodies as known', () => {
        expect(resolveDualPartAssignments(['P1', 'accomp_mid', 'accomp_low']).map(a => a.instrumentKey))
            .toEqual(['first_p1', 'first_p2', 'first_p3']);
    });
});


describe('prefixDualPartName', () => {
    it('prefixes known Rails and accompaniment ids and leaves unknown ids (e.g. drums) unchanged', () => {
        expect(prefixDualPartName('P1', '長笛')).toBe('第一人 長笛');
        expect(prefixDualPartName('P2', '小提琴')).toBe('第一人 小提琴');
        expect(prefixDualPartName('P3', '貝斯')).toBe('第一人 貝斯');
        expect(prefixDualPartName('P2_player', '長笛')).toBe('第二人 長笛');
        expect(prefixDualPartName('accomp_mid', '鋼琴')).toBe('第一人 鋼琴');
        expect(prefixDualPartName('accomp_low', '大提琴')).toBe('第一人 大提琴');
        expect(prefixDualPartName('P4', 'Drum')).toBe('Drum');
        expect(prefixDualPartName('drums', '鼓')).toBe('鼓');
    });

    it('is idempotent and does not invent a label when the id is missing', () => {
        expect(prefixDualPartName('P1', '第一人 長笛')).toBe('第一人 長笛');
        expect(prefixDualPartName('P2_player', '第二人 長笛')).toBe('第二人 長笛');
        expect(prefixDualPartName(null, '長笛')).toBe('長笛');
        expect(dualPlayerLabelForPartId('P2_player')).toBe('第二人');
        expect(dualPlayerLabelForPartId('unknown')).toBeNull();
    });
});
