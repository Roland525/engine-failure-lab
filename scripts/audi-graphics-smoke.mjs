import {chromium} from "playwright";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
const dir="artifacts/audi-graphics", url=process.env.DASHBOARD_URL??"http://127.0.0.1:5186/";
await fs.mkdir(dir,{recursive:true});
const browser=await chromium.launch({channel:"chrome",headless:true,args:["--enable-unsafe-swiftshader","--disable-audio-output"]});
const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];
page.on("pageerror",e=>errors.push(e.message));
await page.route("**/src/main.ts*",async route=>{const response=await route.fetch();await route.fulfill({response,body:(await response.text()).replace("new Lab();","globalThis.auditLab=new Lab();")});});
// The dedicated model can be inspected before root integrates scene selection.
// Only the served module is adapted; no scene source is changed on disk.
await page.route("**/src/graphics/scene.ts*",async route=>{const response=await route.fetch();let body=await response.text();
  if(!body.includes("audi-engine-model"))body='import {AudiEngineModel} from "/src/graphics/audi-engine-model.ts";\n'+body.replaceAll('engineId === "bmw-s85" ? new S85EngineModel() : new EngineModel()', 'engineId === "audi-ea837" ? new AudiEngineModel() : engineId === "bmw-s85" ? new S85EngineModel() : new EngineModel()');
  await route.fulfill({response,body});
});
try{
 await page.goto(url,{waitUntil:"domcontentloaded",timeout:90000});await page.waitForFunction(()=>globalThis.auditLab?.scene,{timeout:90000});
 await page.evaluate(async()=>{auditLab.paused=true;const {Engine}=await import('/src/simulation/engine.ts'),{engineSetup}=await import('/src/data/engines.ts');
   let engine;try{engine=new Engine(engineSetup('audi-ea837'));}catch{engine=new Engine(engineSetup('bmw-s85'));}
   if(engine.state.engineId!=='audi-ea837'){engine.state.cylinders=engine.state.cylinders.slice(0,6);Object.assign(engine.state,{engineId:'audi-ea837',superchargerAngle:0,superchargerRpm:0,superchargerBypass:1});}
   auditLab.engine=engine;auditLab.ui.syncSetup(engine.setup);auditLab.scene.update(engine.state,0);auditLab.scene.controls.enableDamping=false;
 });
 const pose=async(target,camera)=>{await page.evaluate(({target,camera})=>{const s=auditLab.scene;s.targetPosition=s.targetLook=undefined;s.controls.target.set(...target);s.camera.position.set(...camera);s.controls.update();},{target,camera});await page.waitForTimeout(180);};
 await pose([.3,1.6,0],[-5.7,4.5,6.4]);
 const assembly=await page.evaluate(()=>({engine:auditLab.scene.model.engineId,pistons:auditLab.scene.model.pistons.length,valves:auditLab.scene.model.valves.length,rotors:auditLab.scene.model.rotors.length,zones:auditLab.scene.model.zones.length}));
 assert.equal(assembly.engine,"audi-ea837");assert.equal(assembly.pistons,6);assert.equal(assembly.valves,24);assert.equal(assembly.rotors,2);
 for(const [name,target,camera]of [["three-quarter",[.1,1.6,0],[-5.7,4.3,6.4]],["top",[.1,1.8,0],[-1.8,8.4,2.2]],["front",[-.3,1.7,0],[-7.1,2.5,.01]]]){await pose(target,camera);await page.screenshot({path:`${dir}/${name}.png`});}
 for(const view of ["X-Ray","Fluids","Thermal"]){await page.evaluate(view=>auditLab.scene.setView(view),view);await pose([.15,1.8,0],[-3.4,4.4,4.8]);await page.screenshot({path:`${dir}/${view}.png`});}
 await page.evaluate(()=>auditLab.scene.setView("Normal"));
 await page.setViewportSize({width:390,height:844});await page.evaluate(()=>auditLab.scene.preset("Overview"));await page.waitForTimeout(1000);await page.screenshot({path:`${dir}/phone.png`});
 assert.deepEqual(errors,[]);await fs.writeFile(`${dir}/metrics.json`,JSON.stringify({assembly,errors},null,2));console.log(JSON.stringify({assembly,errors}));
}finally{await browser.close();}
