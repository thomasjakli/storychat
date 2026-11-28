import { defineConfig } from 'vite';
export default defineConfig({ define: { 'process.env.NODE_ENV': JSON.stringify('production') }, publicDir: false, build: { outDir: 'public/generated', emptyOutDir: true, lib: { entry: 'frontend/memory/index.ts', name: 'StoryMemoryInspectorBundle', formats: ['iife'], fileName: () => 'memory-inspector.js' } } });
