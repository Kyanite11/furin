import './styles/fonts.css';
import './styles/base.css';
import './styles/ui.css';
import { App } from './app';

const app = new App();
if (import.meta.env.DEV) (window as any).furin = app;
