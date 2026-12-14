// Bounded byte-accounted LRU for embedded artwork. Compatible with Map APIs
// used by folder-art fallback, but never allows unlimited Buffer accumulation.
export function createCoverCache({maxBytes=128*1024*1024}={}){
 if(!Number.isSafeInteger(maxBytes)||maxBytes<1)throw new RangeError('Invalid artwork cache budget');
 class CoverCache extends Map{
  #bytes=0;
  get bytes(){return this.#bytes;}
  get maxBytes(){return maxBytes;}
  get(key){
   if(!super.has(key))return undefined;
   const entry=super.get(key);
   super.delete(key);super.set(key,entry); // most-recently used
   return entry;
  }
  set(key,entry){
   const size=entry?.data?.byteLength;
   if(!Number.isSafeInteger(size)||size<1||size>maxBytes){this.delete(key);return this;}
   this.delete(key);
   while(this.#bytes+size>maxBytes&&this.size){
    this.delete(super.keys().next().value);
   }
   super.set(key,entry);
   this.#bytes+=size;
   return this;
  }
  delete(key){
   if(!super.has(key))return false;
   const entry=super.get(key);
   const deleted=super.delete(key);
   if(deleted)this.#bytes-=entry.data.byteLength;
   return deleted;
  }
  clear(){super.clear();this.#bytes=0;}
 }
 return new CoverCache();
}
