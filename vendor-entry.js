import * as React from 'react'; import * as RDC from 'react-dom/client'; import * as RD from 'react-dom';
window.React = React; window.ReactDOM = { ...RDC, createPortal: RD.createPortal };
