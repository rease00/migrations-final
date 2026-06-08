// scripts/check-heap.mjs — quick V8 / env diagnostic
import v8 from 'node:v8';
const s = v8.getHeapStatistics();
console.log('V8 heap limit MB :', (s.heap_size_limit / 1048576).toFixed(0));
console.log('NODE_OPTIONS     :', process.env.NODE_OPTIONS || '(unset)');
console.log('UV_THREADPOOL_SIZE:', process.env.UV_THREADPOOL_SIZE || '(default 4)');
console.log('Node version     :', process.version);
console.log('V8 version       :', process.versions.v8);
