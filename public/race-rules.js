export const WORLD_SCALE=.25;
export const COURSE_LENGTH=600;
export const FINISH_DISTANCE=(COURSE_LENGTH-100)/WORLD_SCALE;
// Render the distance supplied by the race, including rooms created before an update.
export function courseLayout(distance=FINISH_DISTANCE){
  const finish=(Number.isFinite(distance)&&distance>0?distance:FINISH_DISTANCE)*WORLD_SCALE;
  return {finish,length:finish+100};
}
export const IDLE_STOP_MS=450;
export const VISUAL_IDLE_MS=350;
