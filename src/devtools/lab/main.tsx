/** Entry of the balancing lab page (lab.html, dev server only). */
import { render } from 'preact';
import { LabApp } from './shell/LabApp';

render(<LabApp />, document.getElementById('lab')!);
