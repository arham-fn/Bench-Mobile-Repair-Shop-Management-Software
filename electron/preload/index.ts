import { contextBridge } from 'electron';

contextBridge.exposeInMainWorld('posApi', {
  ping: () => 'pong'
});
