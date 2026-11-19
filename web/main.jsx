import React, {useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Theme} from '@astryxdesign/core/theme';
import {neutralTheme} from '@astryxdesign/theme-neutral/built';
import '@astryxdesign/core/reset.css';
import '@astryxdesign/core/astryx.css';
import '@astryxdesign/theme-neutral/theme.css';
import 'katex/dist/katex.min.css';
import './style.css';
import './course.css';
import Prototype from './src.jsx';
import Course from './course.jsx';

function App() {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const navigate = () => setHash(window.location.hash);
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);
  return /^#(?:fk|ik)-[1-3]$/.test(hash) ? <Prototype/> : <Course hash={hash}/>;
}

createRoot(document.getElementById('root')).render(
  <Theme theme={neutralTheme} mode="dark"><App/></Theme>,
);
