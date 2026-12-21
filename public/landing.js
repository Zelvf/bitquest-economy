// Keep existing world invitations on their original origin and storage keys.
const world=new URLSearchParams(location.search).get('world')
if(world==='Vale'||world==='Ridge')location.replace('/game?world='+world)
