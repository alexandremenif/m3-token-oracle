import { classifySegment } from './src/etl/classify_segments';

const parts = ['md', 'comp', 'time-picker', 'clock-dial', 'color', 'ignore'];
const result = classifySegment('color', 4, parts);

console.log('Classification Result for "color":', result);

if (result && result.role === 'color') {
    console.log('SUCCESS: "color" segment correctly identified.');
} else {
    console.log('FAILURE: "color" segment NOT identified.');
}
