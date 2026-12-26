// The old pages expect a global named Chart. It used to come from an outside website.
import Chart from 'chart.js/auto';

Object.assign(window, { Chart });
