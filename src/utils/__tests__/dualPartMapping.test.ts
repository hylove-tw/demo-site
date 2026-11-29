import { resolveDualPartAssignments } from '../dualPartMapping';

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

