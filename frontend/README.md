# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.

## Run beside another local backend

If port 8000 is occupied, start the new FastAPI backend on 8002 and use
`VITE_API_URL=http://127.0.0.1:8002` when starting or building Vite. In Windows CMD:

```cmd
set "VITE_API_URL=http://127.0.0.1:8002"
npm run dev -- --host 127.0.0.1 --port 5174
```

Open the frontend on 127.0.0.1 too so the CRM session cookie is sent. Without an
explicit override the frontend uses port 8000 for local development, or the same
origin for a hosted build.
