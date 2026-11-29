import { pitchToMidi, transposeMusicXML } from '../musicXmlTranspose';

const parse = (xml: string) => new DOMParser().parseFromString(xml, 'text/xml');
const xmlFor = (fifths: number, parts: string) => parse(`<score-partwise><part-list>${parts.split('</part>').slice(0, -1).map((_, i) => `<score-part id="P${i + 1}"><part-name>P${i + 1}</part-name></score-part>`).join('')}</part-list>${parts}</score-partwise>`);
const pitchMidis = (doc: Document) => Array.from(doc.getElementsByTagName('pitch')).map(p => pitchToMidi(p.getElementsByTagName('step')[0].textContent || 'C', Number(p.getElementsByTagName('alter')[0]?.textContent || 0), Number(p.getElementsByTagName('octave')[0].textContent)));
const sourceParts = (ids = ['P1']) => ids.map(id => `<part id="${id}"><measure number="1"><attributes><key><fifths>0</fifths><mode>major</mode></key></attributes><note><pitch><step>D</step><alter>1</alter><octave>4</octave></pitch><accidental>sharp</accidental><duration>1</duration></note><note><pitch><step>F</step><octave>4</octave></pitch><accidental>sharp</accidental><duration>1</duration></note></measure></part>`).join('');

describe('transposeMusicXML', () => {
    test.each([['Bb', 'major', -2], ['G', 'minor', -2], ['A', 'minor', 0]])('%s %s already-transposed XML keeps pitches', (center, type, fifths) => {
        const doc = parse(`<score-partwise><part-list><score-part id="P1"/></part-list><part id="P1"><measure><attributes><key><fifths>${fifths}</fifths></key></attributes><note><pitch><step>D</step><octave>4</octave></pitch></note></measure></part></score-partwise>`);
        const before = pitchMidis(doc);
        transposeMusicXML(doc, center, type);
        expect(pitchMidis(doc)).toEqual(before);
    });

    test('dual shaped parts already carrying target fifths are not moved', () => {
        const doc = parse(`<score-partwise><part-list><score-part id="P1"/><score-part id="P2"/></part-list><part id="P1"><measure><attributes><key><fifths>-2</fifths></key></attributes><note><pitch><step>D</step><octave>4</octave></pitch></note></measure></part><part id="P2"><measure><attributes><key><fifths>-2</fifths></key></attributes><note><pitch><step>A</step><octave>3</octave></pitch></note></measure></part></score-partwise>`);
        const before = pitchMidis(doc);
        transposeMusicXML(doc, 'Bb', 'major');
        expect(pitchMidis(doc)).toEqual(before);
    });

    test('C major reference moves by ten semitones and refreshes accidentals', () => {
        const doc = xmlFor(0, sourceParts());
        const before = pitchMidis(doc);
        transposeMusicXML(doc, 'Bb', 'major');
        expect(pitchMidis(doc)).toEqual(before.map(n => n + 10));
        expect(Array.from(doc.getElementsByTagName('accidental')).map(e => e.textContent)).toEqual(['flat']);
    });

    test('drum parts are untouched', () => {
        const doc = parse(`<score-partwise><part-list><score-part id="DRUMS"><midi-channel>10</midi-channel></score-part><score-part id="P1"/></part-list><part id="DRUMS"><measure><attributes><key><fifths>0</fifths></key></attributes><note><pitch><step>D</step><octave>4</octave></pitch></note></measure></part><part id="P1"><measure><attributes><key><fifths>0</fifths></key></attributes><note><pitch><step>D</step><octave>4</octave></pitch></note></measure></part></score-partwise>`);
        const drumBefore = pitchMidis(doc.getElementsByTagName('part')[0] as unknown as Document);
        transposeMusicXML(doc, 'Bb', 'major');
        const pitches = Array.from(doc.getElementsByTagName('pitch'));
        expect(pitchToMidi(pitches[0].getElementsByTagName('step')[0].textContent || 'C', 0, 4)).toBe(drumBefore[0]);
    });
});

describe('MusicXML v2 key and accidental handling', () => {
    test('does not transpose melody parts in target fifths when a drum part is in C major', () => {
        const doc = parse(`<score-partwise version="2.0"><part-list><score-part id="PDRUM"><midi-channel>10</midi-channel></score-part><score-part id="P1"/><score-part id="P2"/></part-list><part id="PDRUM"><measure><attributes><key><fifths>0</fifths></key></attributes><note><pitch><step>D</step><octave>4</octave></pitch></note></measure></part><part id="P1"><measure><attributes><key><fifths>-2</fifths></key></attributes><note><pitch><step>D</step><octave>4</octave></pitch></note></measure></part><part id="P2"><measure><attributes><key><fifths>-2</fifths></key></attributes><note><pitch><step>A</step><octave>3</octave></pitch></note></measure></part></score-partwise>`);
        const before = pitchMidis(doc);

        transposeMusicXML(doc, 'Bb', 'major');

        expect(pitchMidis(doc)).toEqual(before);
        expect(Array.from(doc.getElementsByTagName('fifths')).map(elem => elem.textContent)).toEqual(['0', '-2', '-2']);
    });

    test('places generated accidental after type and before stem and notations', () => {
        const doc = parse(`<score-partwise><part-list><score-part id="P1"/></part-list><part id="P1"><measure><attributes><key><fifths>0</fifths></key></attributes><note><pitch><step>D</step><alter>1</alter><octave>4</octave></pitch><duration>1</duration><type>quarter</type><stem>up</stem><notations/></note></measure></part></score-partwise>`);

        transposeMusicXML(doc, 'Bb', 'major');

        const note = doc.getElementsByTagName('note')[0];
        const children = Array.from(note.children).map(child => child.tagName);
        expect(children.indexOf('accidental')).toBeGreaterThan(children.indexOf('type'));
        expect(children.indexOf('accidental')).toBeLessThan(children.indexOf('stem'));
        expect(children.indexOf('accidental')).toBeLessThan(children.indexOf('notations'));
    });
});
