import test from 'node:test';
import assert from 'node:assert/strict';
import {photoDimensions,validatePhoto,MAX_SOURCE_BYTES} from '../public/product-media.js';
test('photo sizing preserves aspect ratio, avoids upscaling and caps longest edge',()=>{
 assert.deepEqual(photoDimensions(1080,1920),{width:1013,height:1800});
 assert.deepEqual(photoDimensions(300,200),{width:300,height:200});
 assert.deepEqual(photoDimensions(3600,2400),{width:1800,height:1200});
});
test('invalid or oversized decoded dimensions are rejected',()=>{
 for(const [w,h] of [[0,1],[1,0],[10000,10000],[1.5,2]])assert.throws(()=>photoDimensions(w,h));
});
test('source file format and size are restricted',()=>{
 for(const type of ['image/jpeg','image/png','image/webp'])assert.doesNotThrow(()=>validatePhoto({type,size:100}));
 for(const file of [null,{type:'image/svg+xml',size:1},{type:'image/jpeg',size:0},{type:'image/png',size:MAX_SOURCE_BYTES+1}])assert.throws(()=>validatePhoto(file));
});
