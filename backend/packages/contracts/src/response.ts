/**
 * The shape of EVERY JSON response the API sends, success or failure:
 *
 *   { "status": 200, "success": true, "message": "Order sent", "data": { ... } }
 *
 * - `status`  the HTTP status code, repeated in the body.
 * - `success` true for status below 400, false otherwise.
 * - `message` one line for people (the machine-readable error code is in the `X-Error-Code` response header).
 * - `data`    the payload (object or array), or `[]` when there is nothing to send. On a validation error it is the
 *             list of field problems `[{ path, message }]`; some business errors add one object with details.
 *
 * The only bodiless response is `304 Not Modified` (an HTTP cache hit), which by definition has no body.
 */
export interface ApiResponse<T = unknown> {
  status: number;
  success: boolean;
  message: string;
  data: T;
}

/** One problem with one input field, as returned in `data` of a 400 validation error. */
export interface ApiFieldIssue {
  path: string;
  message: string;
}
