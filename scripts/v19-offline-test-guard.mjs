// Regression tests may use mocked fetch or loopback fixtures only.
// Block unmocked remote traffic before the network layer, including redirects.
import net from 'node:net';
const allowed=host=>['127.0.0.1','::1','localhost','[::1]'].includes(String(host));
const original=globalThis.fetch;
globalThis.fetch=async(input,options={})=>{
 const url=new URL(input instanceof Request?input.url:String(input));
 if(!allowed(url.hostname))throw new Error('Offline regression guard: external fetch blocked');
 return original(input,{...options,redirect:'manual'});
};
const connect=net.Socket.prototype.connect;
net.Socket.prototype.connect=function(...args){
 const a=Array.isArray(args[0])?args[0][0]:args[0];
 const host=typeof a==='object'?(a.host??'localhost'):(typeof args[1]==='string'?args[1]:'localhost');
 if(!allowed(host))throw new Error('Offline regression guard: external socket blocked');
 return connect.apply(this,args);
};
