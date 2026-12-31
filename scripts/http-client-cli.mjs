import path from 'node:path';
import {stateDir,configDir} from './environment.mjs';
import {consumeHttpInput,sendRequest,ApiCollections} from './http-client.mjs';

let store;
try{
  const [argument]=process.argv.slice(2);if(!argument?.startsWith('@'))throw Error('Use a temporary HTTP input file');
  const input=consumeHttpInput(argument.slice(1),path.join(configDir,'data'));
  let result;
  if(input.operation==='send')result=await sendRequest(input.request,input.variables);
  else{
    store=new ApiCollections(path.join(stateDir,'api-client.sqlite'));
    if(input.operation==='list')result=store.read(input.scope);
    else if(input.operation==='save-request')result=store.saveRequest(input.scope,input.request);
    else if(input.operation==='delete-request')result=store.deleteRequest(input.scope,input.id);
    else if(input.operation==='save-environment')result=store.saveEnvironment(input.scope,input.environment);
    else throw Error('Unknown API client operation');
  }
  process.stdout.write(JSON.stringify(result));
}catch(error){process.stderr.write(JSON.stringify({error:error.message}));process.exitCode=1;}finally{store?.close();}
