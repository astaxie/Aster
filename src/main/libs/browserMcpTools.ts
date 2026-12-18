import { writeFile } from 'node:fs/promises';

import { BrowserCredentialLoginTool } from '../../shared/browserCredentials/constants';
import { AgentBrowserNavigation } from '../../shared/browserWebAccess/constants';
import type { BrowserToolResponse } from './mcpBridgeServer';

export const BrowserScreenshotTool = 'take_screenshot';

const definitions: [string, Record<string, unknown>, string?][] = [
  ['list_pages', {}],
  ['new_page', { url: { type: 'string' }, timeout: { type: 'number' } }],
  ['select_page', { pageId: { type: 'number' }, bringToFront: { type: 'boolean' } }],
  ['close_page', { pageId: { type: 'number' } }],
  ['navigate_page', { pageId: { type: 'number' }, type: { type: 'string', enum: Object.values(AgentBrowserNavigation) }, url: { type: 'string' }, timeout: { type: 'number' } }, 'Open a URL, go back, go forward, or reload. Defaults to the selected page.'],
  ['take_snapshot', { pageId: { type: 'number' }, verbose: { type: 'boolean' } }, 'Read the current page accessibility tree. Use its element id as the uid for click or fill.'],
  [BrowserScreenshotTool, { pageId: { type: 'number' }, filePath: { type: 'string' }, format: { type: 'string' }, uid: { type: 'string' }, fullPage: { type: 'boolean' } }, 'Capture the page as an image, or save it to the requested filePath.'],
  ['click', { pageId: { type: 'number' }, uid: { type: 'string' }, dblClick: { type: 'boolean' } }],
  ['fill', { pageId: { type: 'number' }, uid: { type: 'string' }, value: { type: 'string' } }],
  ['fill_form', { pageId: { type: 'number' }, elements: { type: 'array', items: { type: 'object' } } }],
  ['hover', { pageId: { type: 'number' }, uid: { type: 'string' } }],
  ['drag', { pageId: { type: 'number' }, from_uid: { type: 'string' }, to_uid: { type: 'string' } }],
  ['upload_file', { pageId: { type: 'number' }, uid: { type: 'string' }, filePath: { type: 'string' } }],
  ['press_key', { pageId: { type: 'number' }, key: { type: 'string' } }],
  ['resize_page', { pageId: { type: 'number' }, width: { type: 'number' }, height: { type: 'number' } }],
  ['handle_dialog', { pageId: { type: 'number' }, action: { type: 'string' }, promptText: { type: 'string' } }],
  ['evaluate_script', { pageId: { type: 'number' }, function: { type: 'string' }, args: { type: 'array' } }],
  ['wait_for', { pageId: { type: 'number' }, text: { type: 'string' }, timeout: { type: 'number' } }],
  [BrowserCredentialLoginTool.Name, {
    pageId: { type: 'number' },
    accountHint: { type: 'string' },
    reason: { type: 'string' },
  }, 'Sign in through an isolated Aster login view with a credential saved for the current website. The password is never returned to the Agent. This may ask the user for approval; after approval, continue the task without asking the user to type or paste the password.'],
];

export const browserMcpTools = definitions.map(([name, properties, description]) => ({
  name,
  description: description || 'Operate the Aster managed browser.',
  inputSchema: { type: 'object', properties, additionalProperties: true },
}));

export async function browserScreenshotResult(
  result: BrowserToolResponse, args: Record<string, unknown>, signal: AbortSignal,
): Promise<BrowserToolResponse> {
  const image = result.structuredContent?.imageBase64;
  if (typeof image !== 'string' || !image) {
    return { content: [{ type: 'text', text: 'Aster browser screenshot data is missing.' }], isError: true };
  }
  const jpeg = result.structuredContent?.format === 'jpeg';
  const format = jpeg ? 'jpeg' : 'png';
  const file = args.filePath;
  if (typeof file !== 'string' || !file) {
    return { content: [{ type: 'image', data: image, mimeType: 'image/' + format }] };
  }
  const hasExtension = jpeg ? /\.jpe?g$/i.test(file) : /\.png$/i.test(file);
  const destination = hasExtension ? file : file + '.' + format;
  signal.throwIfAborted();
  await writeFile(destination, Buffer.from(image, 'base64'), { signal });
  return {
    content: [{ type: 'text', text: 'Screenshot saved to ' + destination }],
    structuredContent: { message: 'Screenshot saved.', filePath: destination },
  };
}
