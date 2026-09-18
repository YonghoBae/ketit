import {FileBlob, SpreadsheetFile} from '@oai/artifact-tool';
const wb=await SpreadsheetFile.importXlsx(await FileBlob.load('C:/Users/SSAFY/Downloads/이수교과목_20260316220224.xlsx'));
console.log((await wb.inspect({kind:'workbook,sheet,table',maxChars:3000,tableMaxRows:2,tableMaxCols:9})).ndjson);
console.log((await wb.inspect({kind:'table',range:'Guide!A7:F8',include:'values,formulas',maxChars:2000,tableMaxRows:2,tableMaxCols:6})).ndjson);
console.log((await wb.inspect({kind:'match',searchTerm:'#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A|#NUM!|#NULL!',options:{useRegex:true,maxResults:20},maxChars:1000})).ndjson);
