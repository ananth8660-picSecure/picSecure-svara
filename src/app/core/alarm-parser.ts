/** Strict local parser: never silently guesses missing calendar dates or times. */
export function parseAlarmCommand(command: string, now = new Date()): { at: string; label: string } | { question: string } {
 const q=command.toLowerCase();
 const time=q.match(/\b(?:at\s+)?(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)\b/);
 if(!time)return {question:'What time should I set the alarm? Say 7:30 AM and today, tomorrow, or a YYYY-MM-DD date.'};
 const relative=q.match(/\b(today|tomorrow)\b/);
 const absolute=q.match(/\b(20\d{2})-(0[1-9]|1[0-2])-([0-2]\d|3[01])\b/);
 if(!relative&&!absolute)return {question:'For which date? Say today, tomorrow, or YYYY-MM-DD.'};
 const hour=(Number(time[1])%12)+(time[3]==='pm'?12:0);
 const minute=Number(time[2]||0);
 const at=new Date(now.getTime());
 if(absolute){const year=Number(absolute[1]),month=Number(absolute[2])-1,day=Number(absolute[3]);at.setFullYear(year,month,day);if(at.getFullYear()!==year||at.getMonth()!==month||at.getDate()!==day)return {question:'That calendar date is invalid. Use YYYY-MM-DD.'};}
 else if(relative?.[1]==='tomorrow')at.setDate(at.getDate()+1);
 at.setHours(hour,minute,0,0);
 if(at.getTime()<=now.getTime())return {question:'That time has passed. Choose a future date and time.'};
 return {at:at.toISOString(),label:'Svara voice alarm'};
}
