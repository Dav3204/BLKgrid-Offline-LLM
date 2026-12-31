import type { RefObject } from 'react';
import type { WebContext } from './context';
export type BrowserHandle = { back: () => void; forward: () => void; reload: () => void; extract: () => void };
export type Navigation = { url: string; title: string; back: boolean; forward: boolean; loading: boolean };
export type BrowserSurfaceProps = {
  ref: RefObject<BrowserHandle | null>;
  url: string;
  onNavigate: (state: Navigation) => void;
  onExcerpt: (page: WebContext) => void;
  onError: (message: string) => void;
};
