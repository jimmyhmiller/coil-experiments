// Development-only checker protocol. Resource errors, verifier failures and
// abnormal exits are execution failures, never evidence of syntax rejection.
export function classifyFrontendOutput(output) {
 if(output.error||output.signal)return 'execution-failure';
 if(output.status===0)return 'accepted';
 if(output.status!==1||output.stderr)return 'execution-failure';
 const error=(output.stdout||'').match(/^parse error=(\d+) offset=\d+(?: events=\d+\/\d+)?\n$/);
 // UNEXPECTED, EXPECTED, and AFTER_TERMINATOR are language diagnostics.
 // CAPACITY/BUILDER/SCRATCH and generic recognizer resource codes are excluded.
 return error&&[1,2,4].includes(Number(error[1]))?'rejected':'execution-failure';
}
