export type DualInstrumentKey = 'first_p1' | 'first_p2' | 'first_p3' | 'second_p1' | 'second_p2' | 'second_p3';
export type DualVolumeKey = 'first_volume' | 'second_volume';

export interface DualPartAssignment {
    instrumentKey: DualInstrumentKey;
    volumeKey: DualVolumeKey;
}

const EXPECTED_ASSIGNMENTS: Record<string, DualPartAssignment> = {
    P1: { instrumentKey: 'first_p1', volumeKey: 'first_volume' },
    P2: { instrumentKey: 'first_p2', volumeKey: 'first_volume' },
    P2_player: { instrumentKey: 'second_p1', volumeKey: 'second_volume' },
    P3: { instrumentKey: 'first_p3', volumeKey: 'first_volume' },
};

// music-gen's saved score with an accompaniment preset (replace / layer mode)
// keeps P1 and P2_player and adds its own accompaniment parts, rendered with
// first_p2 / first_p3 (see music-gen pipeline `accompaniment_instruments`).
const ACCOMPANIMENT_ASSIGNMENTS: Record<string, DualPartAssignment> = {
    accomp_mid: { instrumentKey: 'first_p2', volumeKey: 'first_volume' },
    accomp_low: { instrumentKey: 'first_p3', volumeKey: 'first_volume' },
};

const KNOWN_ASSIGNMENTS: Record<string, DualPartAssignment> = {
    ...EXPECTED_ASSIGNMENTS,
    ...ACCOMPANIMENT_ASSIGNMENTS,
};

const POSITIONAL_ASSIGNMENTS: DualPartAssignment[] = [
    { instrumentKey: 'first_p1', volumeKey: 'first_volume' },
    { instrumentKey: 'first_p2', volumeKey: 'first_volume' },
    { instrumentKey: 'first_p3', volumeKey: 'first_volume' },
    { instrumentKey: 'second_p1', volumeKey: 'second_volume' },
    { instrumentKey: 'second_p2', volumeKey: 'second_volume' },
    { instrumentKey: 'second_p3', volumeKey: 'second_volume' },
];

export function resolveDualPartAssignments(partIds: string[]): DualPartAssignment[] {
    const isKnown = (id: string) => Object.prototype.hasOwnProperty.call(KNOWN_ASSIGNMENTS, id);
    const unique = new Set(partIds).size === partIds.length;
    // Rails' four parts exactly, or music-gen's accompaniment layout: both
    // melody parts plus only known accompaniment ids. Anything else (legacy
    // 6-part scores, unknown or duplicated ids) keeps the positional order.
    const isRailsLayout = partIds.length === Object.keys(EXPECTED_ASSIGNMENTS).length
        && partIds.every(id => Object.prototype.hasOwnProperty.call(EXPECTED_ASSIGNMENTS, id));
    const isAccompanimentLayout = partIds.includes('P1') && partIds.includes('P2_player')
        && partIds.some(id => Object.prototype.hasOwnProperty.call(ACCOMPANIMENT_ASSIGNMENTS, id))
        && partIds.every(isKnown);

    if (unique && (isRailsLayout || isAccompanimentLayout)) {
        return partIds.map(id => KNOWN_ASSIGNMENTS[id]);
    }

    return partIds.map((_, index) => POSITIONAL_ASSIGNMENTS[index]).filter(
        (assignment): assignment is DualPartAssignment => assignment !== undefined
    );
}
