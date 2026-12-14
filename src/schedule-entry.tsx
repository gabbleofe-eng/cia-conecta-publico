import React from 'react';
import {createRoot} from 'react-dom/client';
import Planner from './schedule/planner';
import './schedule/styles.css';
createRoot(document.getElementById('root')!).render(<Planner/>);
