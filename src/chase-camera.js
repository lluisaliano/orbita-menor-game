import { Quaternion, Vector3 } from "three";

export function chaseFrame() {
  const bearing = new Vector3(), up = new Vector3(), look = new Vector3();
  return (camera, focus, cameraPosition, preferredUp, verticalOffset) => {
    camera.position.copy(cameraPosition);
    bearing.subVectors(focus,cameraPosition).normalize();
    up.copy(preferredUp).addScaledVector(bearing,-preferredUp.dot(bearing));
    if(up.lengthSq()<.0001) {
      up.set(Math.abs(bearing.z)<.8?0:1,0,Math.abs(bearing.z)<.8?1:0);
      up.addScaledVector(bearing,-up.dot(bearing));
    }
    up.normalize();
    camera.up.copy(up);
    // Keep focus exactly centered horizontally even while easing direction,
    // crossing a terrain boundary, or returning from a different game state.
    camera.lookAt(look.copy(focus).addScaledVector(up,verticalOffset));
  };
}

export function followHeading() {
  const heading=new Vector3(0,0,-1), target=new Quaternion(), ease=new Quaternion();
  return (dir,alpha,reset=false) => {
    if(reset)heading.copy(dir);
    else {
      target.setFromUnitVectors(heading,dir);
      ease.identity().slerp(target,alpha);
      heading.applyQuaternion(ease).normalize();
    }
    return heading;
  };
}
