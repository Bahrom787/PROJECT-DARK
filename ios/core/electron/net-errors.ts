/** Names and numbers of Chromium's network errors for the ones iOS reports (NSURLErrorDomain). */
const TABLE: Record<number, [code: number, name: string]> = {
  [-999]: [-3, 'ERR_ABORTED'],
  [-1000]: [-300, 'ERR_INVALID_URL'],
  [-1001]: [-118, 'ERR_CONNECTION_TIMED_OUT'],
  [-1002]: [-301, 'ERR_DISALLOWED_URL_SCHEME'],
  [-1003]: [-105, 'ERR_NAME_NOT_RESOLVED'],
  [-1004]: [-102, 'ERR_CONNECTION_REFUSED'],
  [-1005]: [-101, 'ERR_CONNECTION_RESET'],
  [-1006]: [-105, 'ERR_NAME_NOT_RESOLVED'],
  [-1007]: [-310, 'ERR_TOO_MANY_REDIRECTS'],
  [-1008]: [-2, 'ERR_FAILED'],
  [-1009]: [-106, 'ERR_INTERNET_DISCONNECTED'],
  [-1010]: [-310, 'ERR_TOO_MANY_REDIRECTS'],
  [-1011]: [-320, 'ERR_INVALID_RESPONSE'],
  [-1017]: [-320, 'ERR_INVALID_RESPONSE'],
  [-1018]: [-106, 'ERR_INTERNET_DISCONNECTED'],
  [-1020]: [-106, 'ERR_INTERNET_DISCONNECTED'],
  [-1100]: [-6, 'ERR_FILE_NOT_FOUND'],
  [-1102]: [-10, 'ERR_ACCESS_DENIED'],
  [-1200]: [-107, 'ERR_SSL_PROTOCOL_ERROR'],
  [-1201]: [-201, 'ERR_CERT_DATE_INVALID'],
  [-1202]: [-202, 'ERR_CERT_AUTHORITY_INVALID'],
  [-1203]: [-202, 'ERR_CERT_AUTHORITY_INVALID'],
  [-1204]: [-201, 'ERR_CERT_DATE_INVALID'],
  [-1205]: [-110, 'ERR_SSL_CLIENT_AUTH_CERT_NEEDED'],
  [-1206]: [-110, 'ERR_SSL_CLIENT_AUTH_CERT_NEEDED'],
};

/** `code` is iOS's; 0 stands for an error that is not about the network. */
export function chromiumError(code: number): { code: number; name: string } {
  const [number, name] = TABLE[code] ?? [-2, 'ERR_FAILED'];
  return { code: number, name };
}
