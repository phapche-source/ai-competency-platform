/** Script put into each page of a SCORM package: the API the package looks for, saving to our address. */
export function scormShim(commitUrl: string, state: Record<string, string>) {
  const json = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");
  return `<script>(function(){
var url=${json(commitUrl)},saved=${json(state)},data={},dirty={},on=false,err="0",timer;
for(var k in saved)data[k]=saved[k];
var fixed={"cmi.core.student_id":"learner","cmi.core.student_name":"Learner","cmi.learner_id":"learner","cmi.learner_name":"Learner","cmi.core.lesson_mode":"normal","cmi.mode":"normal","cmi.core.credit":"credit","cmi.credit":"credit","cmi._version":"1.0"};
function def(k){if(k in fixed)return fixed[k];if(k==="cmi.core.lesson_status")return "not attempted";if(k==="cmi.completion_status"||k==="cmi.success_status")return "unknown";if(k==="cmi.core.entry"||k==="cmi.entry")return data["cmi.suspend_data"]?"resume":"ab-initio";
 var m=k.match(/^(.+)\\._count$/);if(m){var n=0;for(var i in data){var r=i.slice(m[1].length+1).match(/^(\\d+)\\./);if(i.indexOf(m[1]+".")===0&&r)n=Math.max(n,+r[1]+1)}return String(n)}return ""}
function send(){clearTimeout(timer);var d=dirty,any=false;for(var k in d){any=true;break}if(!any)return "true";dirty={};try{fetch(url,{method:"POST",body:JSON.stringify(d),keepalive:JSON.stringify(d).length<60000}).catch(function(){for(var k in d)if(!(k in dirty))dirty[k]=d[k]})}catch(e){}return "true"}
var a={init:function(){on=true;err="0";return "true"},fin:function(){on=false;return send()},get:function(k){err="0";return k in data?data[k]:def(k)},set:function(k,v){err="0";v=String(v);data[k]=v;dirty[k]=v;clearTimeout(timer);timer=setTimeout(send,3000);return "true"},commit:send,last:function(){return err},str:function(){return ""}};
window.API={LMSInitialize:a.init,LMSFinish:a.fin,LMSGetValue:a.get,LMSSetValue:a.set,LMSCommit:a.commit,LMSGetLastError:a.last,LMSGetErrorString:a.str,LMSGetDiagnostic:a.str};
window.API_1484_11={Initialize:a.init,Terminate:a.fin,GetValue:a.get,SetValue:a.set,Commit:a.commit,GetLastError:a.last,GetErrorString:a.str,GetDiagnostic:a.str};
addEventListener("pagehide",send);
})();</script>`;
}
