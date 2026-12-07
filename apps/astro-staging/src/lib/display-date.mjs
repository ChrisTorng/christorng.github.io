const dateParts = /^(\d{4})([-/])(\d{1,2})\2(\d{1,2})$/;
const timestampParts = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/i;
const taipei = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Taipei', year: 'numeric', month: 'numeric', day: 'numeric',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

export function canonicalDate(value) {
  const parts = dateParts.exec(String(value ?? '').trim());
  if (!parts) return '';
  const [, year, , month, day] = parts;
  if (year==='0000') return '';
  const iso = year+'-'+month.padStart(2,'0')+'-'+day.padStart(2,'0');
  const date = new Date(iso+'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(iso+'T') ? iso : '';
}

export function displayDate(value) {
  const iso = canonicalDate(value);
  if (iso) {
    const [year,month,day] = iso.split('-');
    return {date:year+'/'+Number(month)+'/'+Number(day), datetime:iso};
  }
  if (!timestampParts.test(value) || !canonicalDate(value.slice(0,10))) return null;
  const instant = new Date(value);
  if (!Number.isFinite(instant.getTime())) return null;
  const {year,month,day,hour,minute,second} = Object.fromEntries(
    taipei.formatToParts(instant).map(({type,value})=>[type,value]),
  );
  const date = year.padStart(4,'0')+'/'+Number(month)+'/'+Number(day);
  return {date, datetime:value, tooltip:date+' '+hour+':'+minute+':'+second+'（台灣時間）'};
}

export function dateMarkup(value, attributes='') {
  const info = displayDate(value);
  if (!info) return '';
  const tooltip = info.tooltip ? ' tabindex="0" data-date-tooltip="'+info.tooltip+'"' : '';
  return '<time'+attributes+' datetime="'+info.datetime+'"'+tooltip+'>'+info.date+'</time>';
}

// Render dates in public HTML only. Snapshots and RSS retain their original timestamps.
export function formatContentDates(html, primaryDate) {
  return html.replace(/<time\b([^>]*?)\sdatetime=(["'])([^"']+)\2([^>]*)>[^<]*<\/time>/gi,
    (markup,before,_quote,value,after)=>{
      const date = primaryDate || value;
      primaryDate = undefined;
      const attributes = before+after;
      return /\bdata-date-tooltip=/.test(attributes) ? markup : dateMarkup(date,attributes) || markup;
    });
}
