const { contextBridge } = require('electron');

const apiArgument = process.argv.find((argument) => argument.startsWith('--seeta-api-base='));
const apiBase = apiArgument ? apiArgument.slice('--seeta-api-base='.length) : '';

contextBridge.exposeInMainWorld('seetaConfig', Object.freeze({ apiBase }));
