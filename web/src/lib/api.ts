import type { ApplicationPayload } from './payload';
import type { Meta, Receipt } from './types';

const BASE = (import.meta.env.VITE_API_BASE ?? '/api').replace(/\/+$/, '');

export interface ApiIssue {
  path: string;
  message: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly issues: ApiIssue[] = [],
  ) {
    super(message);
  }
}

function toApiError(status: number, body: unknown): ApiError {
  const data = (body && typeof body === 'object' ? body : {}) as { code?: string; message?: unknown; issues?: ApiIssue[] };
  const message = typeof data.message === 'string' ? data.message : 'Something went wrong. Please try again.';
  if (status === 413) {
    return new ApiError(status, data.code ?? 'TOO_LARGE', data.code ? message : 'One of the files is too large. Each file must be under 10 MB.');
  }
  if (status === 429) {
    return new ApiError(status, 'RATE_LIMITED', 'Too many attempts from this connection. Please wait a few minutes and try again.');
  }
  return new ApiError(status, data.code ?? `HTTP_${status}`, message, Array.isArray(data.issues) ? data.issues : []);
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, init);
  } catch {
    throw new ApiError(0, 'NETWORK', 'We could not reach the server. Check your internet connection and try again.');
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) throw toApiError(response.status, body);
  return body as T;
}

export const getMeta = () => request<Meta>('/meta');

export function precheck(body: {
  turnstileToken?: string;
  data: ApplicationPayload;
  documents: Record<string, { size: number; type: string }[]>;
}) {
  return request<{ ticket: string; expiresAt: string }>('/applications/precheck', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

/** Multipart upload with progress (fetch cannot report upload progress). */
export function uploadApplication(options: {
  data: ApplicationPayload;
  files: [string, File][];
  ticket: string;
  onProgress: (fraction: number) => void;
}): Promise<Receipt> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append('data', JSON.stringify(options.data));
    for (const [key, file] of options.files) form.append(key, file, file.name);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${BASE}/applications`);
    xhr.setRequestHeader('X-Submission-Ticket', options.ticket);
    xhr.responseType = 'json';
    xhr.timeout = 30 * 60 * 1000;
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) options.onProgress(event.loaded / event.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve(xhr.response as Receipt);
      else reject(toApiError(xhr.status, xhr.response));
    };
    const lost = () =>
      reject(new ApiError(0, 'NETWORK', 'The connection dropped while uploading. Your answers and documents are still saved on this device — try again when the connection is better.'));
    xhr.onerror = lost;
    xhr.ontimeout = lost;
    xhr.send(form);
  });
}
