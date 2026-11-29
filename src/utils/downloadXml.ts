import { fetchRenderedScore } from '../services/musicGenService';

interface DownloadXmlOptions {
    taskId?: string;
    fallbackXml: string;
    applyParams: (xml: string) => string;
    fileName: string;
}

// DOMParser does not throw on malformed input: it returns a <parsererror>
// document that would serialize into a broken file. Treat that as a failure.
function isUsableMusicXml(xml: string): boolean {
    if (!xml) return false;
    const doc = new DOMParser().parseFromString(xml, 'text/xml');
    return doc.getElementsByTagName('parsererror').length === 0
        && doc.getElementsByTagName('score-partwise').length > 0;
}

export async function resolveDownloadXml({ taskId, fallbackXml, applyParams }: DownloadXmlOptions): Promise<string> {
    if (!taskId) return fallbackXml;

    try {
        const renderedXml = await fetchRenderedScore(taskId);
        if (typeof renderedXml !== 'string' || renderedXml.length === 0) return fallbackXml;

        // music21 already writes the beams in its normalized rendered score,
        // so only the user-visible parameters are applied (no auto-beam pass).
        const processed = applyParams(renderedXml);
        return isUsableMusicXml(processed) ? processed : fallbackXml;
    } catch (_error) {
        return fallbackXml;
    }
}

export async function downloadXml(options: DownloadXmlOptions): Promise<void> {
    const xml = await resolveDownloadXml(options);
    const blob = new Blob([xml], { type: 'application/xml' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = options.fileName;
    anchor.click();
    URL.revokeObjectURL(url);
}
