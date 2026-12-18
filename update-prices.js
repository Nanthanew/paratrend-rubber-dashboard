const {spawnSync}=require('node:child_process')
const r=spawnSync(process.env.PYTHON|| (process.platform==='win32'?'python':'python3'),['refresh.py'],{cwd:__dirname,stdio:'inherit'})
if(r.error)console.error(r.error.message)
process.exitCode=r.status??1
