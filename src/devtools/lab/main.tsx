/** Entry of the balancing lab page (lab.html, dev server only). */
import { render } from 'preact';
import { LabShell } from './LabShell';
import './lab.css';

render(<LabShell />, document.getElementById('lab')!);
