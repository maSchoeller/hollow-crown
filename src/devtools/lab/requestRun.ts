/** Any view can ask the shell to open the "Neuer Lauf" dialog (optionally with a preset). */
export const requestNewRun = (preset?: string): void => void dispatchEvent(new CustomEvent('lab:newrun', { detail: preset }));
