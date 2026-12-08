export interface ThaiIdCardData {
  cid: string;
  prefix: string;
  fname: string;
  mname: string;
  lname: string;
  fullname: string;
  enPrefix: string;
  enFname: string;
  enLname: string;
  enFullname: string;
  birth: string;          // YYYY-MM-DD (CE)
  birthRawBE: string;     // YYYYMMDD (BE)
  ageYears: number | null;
  ageMonths: number | null;
  sex: '1' | '2' | '';    // 1=ชาย, 2=หญิง
  sexText: string;
  address: string;
  issuer: string;
  issueDate: string;
  expireDate: string;
  atrHex: string;
  photoDataUrl?: string;
  source: 'webusb';
  readerName: string;
}

export type UsbReaderStatus =
  | 'unsupported'
  | 'disconnected'
  | 'connecting'
  | 'ready_no_card'
  | 'reading'
  | 'card_ready'
  | 'error';

export interface UsbReaderState {
  status: UsbReaderStatus;
  readerName: string;
  message: string;
  lastCid?: string;
}

interface WebUsbEndpoint {
  endpointNumber: number;
  direction: 'in' | 'out';
  type: 'bulk' | 'interrupt' | 'isochronous';
  packetSize: number;
}

interface WebUsbAlternate {
  alternateSetting: number;
  interfaceClass: number;
  interfaceSubclass: number;
  interfaceProtocol: number;
  endpoints: WebUsbEndpoint[];
}

interface WebUsbInterface {
  interfaceNumber: number;
  alternate: WebUsbAlternate;
  alternates: WebUsbAlternate[];
}

interface WebUsbConfiguration {
  configurationValue: number;
  interfaces: WebUsbInterface[];
}

interface WebUsbDevice {
  vendorId: number;
  productId: number;
  productName?: string;
  manufacturerName?: string;
  opened: boolean;
  configuration: WebUsbConfiguration | null;
  configurations: WebUsbConfiguration[];
  open(): Promise<void>;
  close(): Promise<void>;
  selectConfiguration(configurationValue: number): Promise<void>;
  claimInterface(interfaceNumber: number): Promise<void>;
  releaseInterface(interfaceNumber: number): Promise<void>;
  selectAlternateInterface(interfaceNumber: number, alternateSetting: number): Promise<void>;
  clearHalt(direction: 'in' | 'out', endpointNumber: number): Promise<void>;
  transferOut(endpointNumber: number, data: BufferSource): Promise<{ status: string; bytesWritten: number }>;
  transferIn(endpointNumber: number, length: number): Promise<{ status: string; data?: DataView }>;
}

const KNOWN_READER_FILTERS: Array<{ classCode?: number; vendorId?: number }> = [
  { classCode: 0x0b }, // Standard USB CCID Smart Card
  { vendorId: 0x072f }, // ACS (ACR38U, ACR39U, ACR122)
  { vendorId: 0x058f }, // Alcor Micro (AU9540 / AU9560)
  { vendorId: 0x05e3 }, // Genesys Logic / GLW
  { vendorId: 0x04e6 }, // SCM / Identiv
  { vendorId: 0x08e6 }, // Gemalto / Thales
  { vendorId: 0x096e }, // Feitian
  { vendorId: 0x076b }, // HID OmniKey
  { vendorId: 0x0ca6 }, // Castles
  { vendorId: 0x0bda }, // Realtek Smart Card
  { vendorId: 0x1a40 }, // Rocketek / Terminus
  { vendorId: 0x163c }, // Thai OEM Smart Card
  { vendorId: 0x04cc }, // NXP
];

// Thai National ID Card APDU Commands
const APDU_SELECT_THAI_ID = new Uint8Array([
  0x00, 0xa4, 0x04, 0x00, 0x08,
  0xa0, 0x00, 0x00, 0x00, 0x54, 0x48, 0x00, 0x01,
]);
const APDU_CID = new Uint8Array([0x80, 0xb0, 0x00, 0x04, 0x02, 0x00, 0x0d]);
const APDU_TH_FULLNAME = new Uint8Array([0x80, 0xb0, 0x00, 0x11, 0x02, 0x00, 0x64]);
const APDU_EN_FULLNAME = new Uint8Array([0x80, 0xb0, 0x00, 0x75, 0x02, 0x00, 0x64]);
const APDU_BIRTH = new Uint8Array([0x80, 0xb0, 0x00, 0xd9, 0x02, 0x00, 0x08]);
const APDU_GENDER = new Uint8Array([0x80, 0xb0, 0x00, 0xe1, 0x02, 0x00, 0x01]);
const APDU_ISSUER = new Uint8Array([0x80, 0xb0, 0x00, 0xf6, 0x02, 0x00, 0x64]);
const APDU_ISSUE_DATE = new Uint8Array([0x80, 0xb0, 0x01, 0x67, 0x02, 0x00, 0x08]);
const APDU_EXPIRE_DATE = new Uint8Array([0x80, 0xb0, 0x01, 0x6f, 0x02, 0x00, 0x08]);
const APDU_ADDRESS = new Uint8Array([0x80, 0xb0, 0x15, 0x79, 0x02, 0x00, 0x64]);

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function getUsbApi(): any {
  if (typeof navigator === 'undefined') return null;
  return (navigator as any).usb || null;
}

export function isWebUsbSupported(): boolean {
  return Boolean(getUsbApi());
}

function decodeTis620(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === 0x00) continue;
    if (b < 0x80) {
      out += String.fromCharCode(b);
    } else if ((b >= 0xa1 && b <= 0xda) || (b >= 0xdf && b <= 0xfb)) {
      out += String.fromCharCode(b + 0x0d60);
    } else if (b === 0xa0) {
      out += ' ';
    }
  }
  return out.replace(/\s+/g, ' ').trim();
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map(b => b.toString(16).padStart(2, '0').toUpperCase())
    .join('');
}

function concatBytes(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

function parseBeDateToIso(beStr: string): string {
  const digits = beStr.replace(/\D/g, '');
  if (digits.length < 8) return '';
  const beYear = parseInt(digits.slice(0, 4), 10);
  const ceYear = beYear > 2400 ? beYear - 543 : beYear;
  let mm = parseInt(digits.slice(4, 6), 10);
  let dd = parseInt(digits.slice(6, 8), 10);
  if (!mm || mm < 1 || mm > 12) mm = 1;
  if (!dd || dd < 1 || dd > 31) dd = 1;
  return `${String(ceYear).padStart(4, '0')}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
}

function calcAgeFromIso(iso: string): { years: number | null; months: number | null } {
  if (!iso || iso.length < 10) return { years: null, months: null };
  const [y, m, d] = iso.split('-').map(n => parseInt(n, 10));
  if (!y || !m || !d) return { years: null, months: null };
  const now = new Date();
  let totalMonths = (now.getFullYear() - y) * 12 + (now.getMonth() + 1 - m);
  if (now.getDate() < d) totalMonths -= 1;
  if (totalMonths < 0 || totalMonths > 1560) return { years: null, months: null };
  return { years: Math.floor(totalMonths / 12), months: totalMonths };
}

function findCcidEndpoints(device: WebUsbDevice): {
  interfaceNumber: number;
  alternateSetting: number;
  epIn: number;
  epOut: number;
  inPacketSize: number;
} | null {
  const config = device.configuration || device.configurations?.[0];
  if (!config) return null;

  let fallbackMatch: {
    interfaceNumber: number;
    alternateSetting: number;
    epIn: number;
    epOut: number;
    inPacketSize: number;
  } | null = null;

  for (const iface of config.interfaces || []) {
    const alts = iface.alternates?.length ? iface.alternates : [iface.alternate];
    for (const alt of alts) {
      if (!alt) continue;
      const bulkIn = alt.endpoints?.find(e => e.type === 'bulk' && e.direction === 'in');
      const bulkOut = alt.endpoints?.find(e => e.type === 'bulk' && e.direction === 'out');
      if (bulkIn && bulkOut) {
        const found = {
          interfaceNumber: iface.interfaceNumber,
          alternateSetting: alt.alternateSetting,
          epIn: bulkIn.endpointNumber,
          epOut: bulkOut.endpointNumber,
          inPacketSize: bulkIn.packetSize || 64,
        };
        if (alt.interfaceClass === 0x0b) {
          return found;
        }
        if (!fallbackMatch) fallbackMatch = found;
      }
    }
  }
  return fallbackMatch;
}

class WebUsbThaiIdManager {
  private device: WebUsbDevice | null = null;
  private interfaceNumber = -1;
  private epIn = -1;
  private epOut = -1;
  private inPacketSize = 64;
  private seq = 0;
  private isOldCard2004 = false;
  private busy = false;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private cardAlreadyRead = false;
  private usbEventsBound = false;

  private state: UsbReaderState = {
    status: isWebUsbSupported() ? 'disconnected' : 'unsupported',
    readerName: '',
    message: isWebUsbSupported()
      ? '\u0e22\u0e31\u0e07\u0e44\u0e21\u0e48\u0e44\u0e14\u0e49\u0e40\u0e0a\u0e37\u0e48\u0e2d\u0e21\u0e15\u0e48\u0e2d\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e2d\u0e48\u0e32\u0e19\u0e1a\u0e31\u0e15\u0e23 USB'
      : '\u0e40\u0e1a\u0e23\u0e32\u0e27\u0e4c\u0e40\u0e0b\u0e2d\u0e23\u0e4c\u0e19\u0e35\u0e49\u0e44\u0e21\u0e48\u0e23\u0e2d\u0e07\u0e23\u0e31\u0e1a WebUSB (\u0e01\u0e23\u0e38\u0e13\u0e32\u0e40\u0e1b\u0e34\u0e14\u0e1c\u0e48\u0e32\u0e19 Chrome \u0e1a\u0e19 Android)',
  };

  private stateListeners = new Set<(s: UsbReaderState) => void>();
  private cardListeners = new Set<(c: ThaiIdCardData) => void>();

  constructor() {
    this.bindUsbEvents();
  }

  public getState(): UsbReaderState {
    return { ...this.state };
  }

  public isConnected(): boolean {
    return Boolean(this.device && this.device.opened && this.epIn >= 0 && this.epOut >= 0);
  }

  public onStateChange(fn: (s: UsbReaderState) => void): () => void {
    this.stateListeners.add(fn);
    fn(this.getState());
    return () => {
      this.stateListeners.delete(fn);
    };
  }

  public onCardRead(fn: (c: ThaiIdCardData) => void): () => void {
    this.cardListeners.add(fn);
    return () => {
      this.cardListeners.delete(fn);
    };
  }

  private emitState(patch: Partial<UsbReaderState>) {
    this.state = { ...this.state, ...patch };
    const snap = this.getState();
    this.stateListeners.forEach(fn => {
      try { fn(snap); } catch {}
    });
  }

  private emitCard(card: ThaiIdCardData) {
    this.cardListeners.forEach(fn => {
      try { fn(card); } catch {}
    });
  }

  private bindUsbEvents() {
    const usb = getUsbApi();
    if (!usb || this.usbEventsBound) return;
    this.usbEventsBound = true;

    try {
      usb.addEventListener('disconnect', (ev: any) => {
        if (this.device && ev?.device === this.device) {
          this.stopWatcher();
          this.device = null;
          this.epIn = -1;
          this.epOut = -1;
          this.cardAlreadyRead = false;
          this.emitState({
            status: 'disconnected',
            readerName: '',
            message: '\u0e16\u0e2d\u0e14\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e2d\u0e48\u0e32\u0e19\u0e1a\u0e31\u0e15\u0e23 USB \u0e2d\u0e2d\u0e01\u0e41\u0e25\u0e49\u0e27',
          });
        }
      });

      usb.addEventListener('connect', async (ev: any) => {
        if (!this.isConnected() && ev?.device) {
          try {
            await this.openDevice(ev.device);
            this.startWatcher();
          } catch {}
        }
      });
    } catch {}
  }

  public async tryAutoReconnect(): Promise<boolean> {
    const usb = getUsbApi();
    if (!usb) return false;
    if (this.isConnected()) return true;

    try {
      const devices: WebUsbDevice[] = await usb.getDevices();
      for (const dev of devices) {
        try {
          await this.openDevice(dev);
          this.startWatcher();
          return true;
        } catch {}
      }
    } catch {}
    return false;
  }

  public async connect(allowAnyDevice = false): Promise<boolean> {
    const usb = getUsbApi();
    if (!usb) {
      this.emitState({
        status: 'unsupported',
        message: '\u0e40\u0e1a\u0e23\u0e32\u0e27\u0e4c\u0e40\u0e0b\u0e2d\u0e23\u0e4c\u0e19\u0e35\u0e49\u0e44\u0e21\u0e48\u0e23\u0e2d\u0e07\u0e23\u0e31\u0e1a WebUSB (\u0e43\u0e0a\u0e49 Google Chrome \u0e1a\u0e19 Android)',
      });
      throw new Error('WebUSB is not supported in this browser');
    }

    this.emitState({
      status: 'connecting',
      message: '\u0e01\u0e33\u0e25\u0e31\u0e07\u0e40\u0e0a\u0e37\u0e48\u0e2d\u0e21\u0e15\u0e48\u0e2d\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e2d\u0e48\u0e32\u0e19\u0e1a\u0e31\u0e15\u0e23 USB...',
    });

    try {
      const filters = allowAnyDevice ? [] : KNOWN_READER_FILTERS;
      const dev: WebUsbDevice = await usb.requestDevice({ filters });
      await this.openDevice(dev);
      this.startWatcher();
      return true;
    } catch (err: any) {
      const msg = err?.name === 'NotFoundError'
        ? '\u0e22\u0e01\u0e40\u0e25\u0e34\u0e01\u0e01\u0e32\u0e23\u0e40\u0e25\u0e37\u0e2d\u0e01\u0e2d\u0e38\u0e1b\u0e01\u0e23\u0e13\u0e4c USB'
        : (err?.message || '\u0e40\u0e0a\u0e37\u0e48\u0e2d\u0e21\u0e15\u0e48\u0e2d\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e2d\u0e48\u0e32\u0e19\u0e1a\u0e31\u0e15\u0e23\u0e44\u0e21\u0e48\u0e2a\u0e33\u0e40\u0e23\u0e47\u0e08');
      this.emitState({ status: 'disconnected', readerName: '', message: msg });
      throw err;
    }
  }

  private async openDevice(dev: WebUsbDevice): Promise<void> {
    if (this.device && this.device !== dev && this.device.opened) {
      try { await this.disconnect(); } catch {}
    }

    if (!dev.opened) {
      await dev.open();
    }
    if (dev.configuration === null) {
      const cfgVal = dev.configurations?.[0]?.configurationValue || 1;
      await dev.selectConfiguration(cfgVal);
    }

    const eps = findCcidEndpoints(dev);
    if (!eps) {
      throw new Error('Selected USB device has no CCID bulk endpoints');
    }

    await dev.claimInterface(eps.interfaceNumber);
    if (eps.alternateSetting !== 0) {
      try {
        await dev.selectAlternateInterface(eps.interfaceNumber, eps.alternateSetting);
      } catch {}
    }

    this.device = dev;
    this.interfaceNumber = eps.interfaceNumber;
    this.epIn = eps.epIn;
    this.epOut = eps.epOut;
    this.inPacketSize = eps.inPacketSize;
    this.seq = 0;
    this.cardAlreadyRead = false;

    const rName = [dev.manufacturerName, dev.productName].filter(Boolean).join(' ').trim()
      || `USB SmartCard (${dev.vendorId.toString(16)}:${dev.productId.toString(16)})`;

    this.emitState({
      status: 'ready_no_card',
      readerName: rName,
      message: `\u0e40\u0e0a\u0e37\u0e48\u0e2d\u0e21\u0e15\u0e48\u0e2d\u0e41\u0e25\u0e49\u0e27 (${rName}) \u2022 \u0e40\u0e2a\u0e35\u0e22\u0e1a\u0e1a\u0e31\u0e15\u0e23\u0e1b\u0e23\u0e30\u0e0a\u0e32\u0e0a\u0e19\u0e44\u0e14\u0e49\u0e40\u0e25\u0e22`,
    });
  }

  public async disconnect(): Promise<void> {
    this.stopWatcher();
    const dev = this.device;
    this.device = null;
    this.epIn = -1;
    this.epOut = -1;
    this.cardAlreadyRead = false;

    if (dev && dev.opened) {
      try {
        if (this.interfaceNumber >= 0) {
          await dev.releaseInterface(this.interfaceNumber);
        }
      } catch {}
      try { await dev.close(); } catch {}
    }
    this.interfaceNumber = -1;
    this.emitState({
      status: 'disconnected',
      readerName: '',
      message: '\u0e15\u0e31\u0e14\u0e01\u0e32\u0e23\u0e40\u0e0a\u0e37\u0e48\u0e2d\u0e21\u0e15\u0e48\u0e2d\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e2d\u0e48\u0e32\u0e19\u0e1a\u0e31\u0e15\u0e23 USB \u0e41\u0e25\u0e49\u0e27',
    });
  }

  private nextSeq(): number {
    this.seq = (this.seq + 1) & 0xff;
    return this.seq;
  }

  private async sendCcidCommand(
    msgType: number,
    payload: Uint8Array = new Uint8Array(0),
    p1 = 0,
    p2 = 0,
    p3 = 0
  ): Promise<{ msgType: number; status: number; iccStatus: number; cmdStatus: number; error: number; data: Uint8Array }> {
    if (!this.device || !this.device.opened) {
      throw new Error('USB reader is not connected');
    }

    const seqNum = this.nextSeq();
    const frame = new Uint8Array(10 + payload.length);
    frame[0] = msgType;
    frame[1] = payload.length & 0xff;
    frame[2] = (payload.length >> 8) & 0xff;
    frame[3] = (payload.length >> 16) & 0xff;
    frame[4] = (payload.length >> 24) & 0xff;
    frame[5] = 0x00; // bSlot = 0
    frame[6] = seqNum;
    frame[7] = p1;
    frame[8] = p2;
    frame[9] = p3;
    if (payload.length > 0) {
      frame.set(payload, 10);
    }

    const outRes = await this.device.transferOut(this.epOut, frame);
    if (outRes.status === 'stall') {
      await this.device.clearHalt('out', this.epOut);
      await this.device.transferOut(this.epOut, frame);
    }

    for (let attempt = 0; attempt < 20; attempt++) {
      const rx = await this.readCcidFrame();
      if (rx.seq !== seqNum && attempt < 10) {
        continue;
      }
      const iccStatus = rx.status & 0x03;
      const cmdStatus = (rx.status >> 6) & 0x03;
      if (cmdStatus === 2) {
        continue; // CCID Time Extension
      }
      return {
        msgType: rx.msgType,
        status: rx.status,
        iccStatus,
        cmdStatus,
        error: rx.error,
        data: rx.data,
      };
    }

    throw new Error('CCID reader response timeout');
  }

  private async readCcidFrame(): Promise<{ msgType: number; seq: number; status: number; error: number; data: Uint8Array }> {
    if (!this.device) throw new Error('Device disconnected');

    const readSize = Math.max(512, this.inPacketSize * 8);
    const chunks: Uint8Array[] = [];
    let totalLen = 0;
    let expectedTotal = 10;

    for (let guard = 0; guard < 16; guard++) {
      const res = await this.device.transferIn(this.epIn, readSize);
      if (res.status === 'stall') {
        await this.device.clearHalt('in', this.epIn);
        throw new Error('USB IN endpoint stalled');
      }
      if (!res.data || res.data.byteLength === 0) {
        if (totalLen >= expectedTotal) break;
        continue;
      }
      const bytes = new Uint8Array(res.data.buffer, res.data.byteOffset, res.data.byteLength);
      chunks.push(bytes);
      totalLen += bytes.length;

      if (totalLen >= 10) {
        const merged = chunks.length === 1 ? chunks[0] : concatBytes(chunks);
        const dwLen =
          merged[1] |
          (merged[2] << 8) |
          (merged[3] << 16) |
          ((merged[4] << 24) >>> 0);
        expectedTotal = 10 + dwLen;
        if (merged.length >= expectedTotal) {
          return {
            msgType: merged[0],
            seq: merged[6],
            status: merged[7],
            error: merged[8],
            data: merged.slice(10, expectedTotal),
          };
        }
      }
    }

    throw new Error('Incomplete CCID response frame');
  }

  public async getSlotStatus(): Promise<'present_active' | 'present_inactive' | 'absent'> {
    const resp = await this.sendCcidCommand(0x65); // PC_to_RDR_GetSlotStatus
    if (resp.iccStatus === 0) return 'present_active';
    if (resp.iccStatus === 1) return 'present_inactive';
    return 'absent';
  }

  private async powerOnCard(): Promise<Uint8Array> {
    try {
      await this.sendCcidCommand(0x63); // PC_to_RDR_IccPowerOff
      await sleep(60);
    } catch {}

    const voltages = [0x00, 0x01, 0x02]; // Auto, 5V, 3V
    let lastErr = '';
    for (const v of voltages) {
      const resp = await this.sendCcidCommand(0x62, new Uint8Array(0), v, 0x00, 0x00); // PC_to_RDR_IccPowerOn
      if (resp.cmdStatus === 0 && resp.data.length > 0) {
        return resp.data;
      }
      lastErr = `bStatus=0x${resp.status.toString(16)} bError=0x${resp.error.toString(16)}`;
      await sleep(50);
    }
    throw new Error(`\u0e44\u0e21\u0e48\u0e2a\u0e32\u0e21\u0e32\u0e23\u0e16\u0e40\u0e1b\u0e34\u0e14\u0e44\u0e1f\u0e1a\u0e31\u0e15\u0e23\u0e1b\u0e23\u0e30\u0e0a\u0e32\u0e0a\u0e19\u0e44\u0e14\u0e49 (${lastErr})`);
  }

  private async transmitApdu(apdu: Uint8Array): Promise<{ data: Uint8Array; sw1: number; sw2: number }> {
    const resp = await this.sendCcidCommand(0x6f, apdu, 0x00, 0x00, 0x00); // PC_to_RDR_XfrBlock
    if (resp.cmdStatus !== 0) {
      throw new Error(`Card XfrBlock failed (status=0x${resp.status.toString(16)}, err=0x${resp.error.toString(16)})`);
    }
    if (resp.data.length < 2) {
      throw new Error('Invalid APDU response (too short)');
    }
    const sw1 = resp.data[resp.data.length - 2];
    const sw2 = resp.data[resp.data.length - 1];
    const body = resp.data.slice(0, resp.data.length - 2);
    return { data: body, sw1, sw2 };
  }

  private async sendApduAndGetData(apdu: Uint8Array): Promise<Uint8Array> {
    let res = await this.transmitApdu(apdu);

    if (res.sw1 === 0x6c) {
      const retry = new Uint8Array(apdu);
      retry[retry.length - 1] = res.sw2;
      res = await this.transmitApdu(retry);
    }

    const collected: Uint8Array[] = [];
    if (res.data.length > 0) collected.push(res.data);

    let guard = 0;
    while (res.sw1 === 0x61 && guard < 8) {
      guard++;
      const p2 = this.isOldCard2004 ? 0x01 : 0x00;
      const getResp = new Uint8Array([0x00, 0xc0, 0x00, p2, res.sw2]);
      res = await this.transmitApdu(getResp);
      if (res.data.length > 0) collected.push(res.data);
    }

    if (res.sw1 !== 0x90 || res.sw2 !== 0x00) {
      throw new Error(`SmartCard SW=${res.sw1.toString(16).toUpperCase()}${res.sw2.toString(16).toUpperCase()}`);
    }

    return concatBytes(collected);
  }

  public async readCard(options: { readPhoto?: boolean } = {}): Promise<ThaiIdCardData> {
    if (!this.isConnected()) {
      const reconnected = await this.tryAutoReconnect();
      if (!reconnected) {
        throw new Error('\u0e22\u0e31\u0e07\u0e44\u0e21\u0e48\u0e44\u0e14\u0e49\u0e40\u0e0a\u0e37\u0e48\u0e2d\u0e21\u0e15\u0e48\u0e2d\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e2d\u0e48\u0e32\u0e19\u0e1a\u0e31\u0e15\u0e23 USB');
      }
    }

    if (this.busy) {
      throw new Error('\u0e01\u0e33\u0e25\u0e31\u0e07\u0e2d\u0e48\u0e32\u0e19\u0e1a\u0e31\u0e15\u0e23\u0e2d\u0e22\u0e39\u0e48 \u0e01\u0e23\u0e38\u0e13\u0e32\u0e23\u0e2d\u0e2a\u0e31\u0e01\u0e04\u0e23\u0e39\u0e48');
    }

    this.busy = true;
    this.emitState({
      status: 'reading',
      message: '\u0e01\u0e33\u0e25\u0e31\u0e07\u0e2d\u0e48\u0e32\u0e19\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25\u0e08\u0e32\u0e01\u0e1a\u0e31\u0e15\u0e23\u0e1b\u0e23\u0e30\u0e0a\u0e32\u0e0a\u0e19...',
    });

    try {
      const slot = await this.getSlotStatus();
      if (slot === 'absent') {
        this.emitState({
          status: 'ready_no_card',
          message: '\u0e22\u0e31\u0e07\u0e44\u0e21\u0e48\u0e44\u0e14\u0e49\u0e40\u0e2a\u0e35\u0e22\u0e1a\u0e1a\u0e31\u0e15\u0e23\u0e1b\u0e23\u0e30\u0e0a\u0e32\u0e0a\u0e19 \u0e01\u0e23\u0e38\u0e13\u0e32\u0e40\u0e2a\u0e35\u0e22\u0e1a\u0e1a\u0e31\u0e15\u0e23\u0e43\u0e2b\u0e49\u0e2a\u0e19\u0e34\u0e17',
        });
        throw new Error('\u0e44\u0e21\u0e48\u0e1e\u0e1a\u0e1a\u0e31\u0e15\u0e23\u0e1b\u0e23\u0e30\u0e0a\u0e32\u0e0a\u0e19\u0e43\u0e19\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e2d\u0e48\u0e32\u0e19');
      }

      const atr = await this.powerOnCard();
      const atrHex = bytesToHex(atr);
      this.isOldCard2004 = atr.length >= 2 && atr[0] === 0x3b && atr[1] === 0x67;

      await this.sendApduAndGetData(APDU_SELECT_THAI_ID);

      const cidBytes = await this.sendApduAndGetData(APDU_CID);
      const thNameBytes = await this.sendApduAndGetData(APDU_TH_FULLNAME);
      const enNameBytes = await this.sendApduAndGetData(APDU_EN_FULLNAME);
      const birthBytes = await this.sendApduAndGetData(APDU_BIRTH);
      const genderBytes = await this.sendApduAndGetData(APDU_GENDER);
      const addrBytes = await this.sendApduAndGetData(APDU_ADDRESS);

      let issuer = '';
      let issueDate = '';
      let expireDate = '';
      try {
        issuer = decodeTis620(await this.sendApduAndGetData(APDU_ISSUER));
        issueDate = parseBeDateToIso(decodeTis620(await this.sendApduAndGetData(APDU_ISSUE_DATE)));
        expireDate = parseBeDateToIso(decodeTis620(await this.sendApduAndGetData(APDU_EXPIRE_DATE)));
      } catch {}

      let photoDataUrl: string | undefined;
      if (options.readPhoto) {
        try {
          const photoChunks: Uint8Array[] = [];
          for (let i = 0; i < 20; i++) {
            const offset = 0x017b + i * 0xff;
            const p1 = (offset >> 8) & 0xff;
            const p2 = offset & 0xff;
            const cmd = new Uint8Array([0x80, 0xb0, p1, p2, 0x02, 0x00, 0xff]);
            const chunk = await this.sendApduAndGetData(cmd);
            photoChunks.push(chunk);
          }
          const fullPhoto = concatBytes(photoChunks);
          let endPos = fullPhoto.length;
          for (let j = fullPhoto.length - 2; j >= 0; j--) {
            if (fullPhoto[j] === 0xff && fullPhoto[j + 1] === 0xd9) {
              endPos = j + 2;
              break;
            }
          }
          const jpeg = fullPhoto.slice(0, endPos);
          let bin = '';
          for (let k = 0; k < jpeg.length; k++) bin += String.fromCharCode(jpeg[k]);
          photoDataUrl = `data:image/jpeg;base64,${btoa(bin)}`;
        } catch {}
      }

      const cid = decodeTis620(cidBytes).replace(/\D/g, '').slice(0, 13);
      if (cid.length !== 13) {
        throw new Error(`\u0e40\u0e25\u0e02\u0e1a\u0e31\u0e15\u0e23\u0e17\u0e35\u0e48\u0e2d\u0e48\u0e32\u0e19\u0e44\u0e14\u0e49\u0e44\u0e21\u0e48\u0e04\u0e23\u0e1a 13 \u0e2b\u0e25\u0e31\u0e01 (${cid})`);
      }

      const thParts = decodeTis620(thNameBytes).split('#').map(s => s.trim());
      const prefix = thParts[0] || '';
      const fname = thParts[1] || '';
      const mname = thParts[2] || '';
      const lname = thParts[3] || '';
      const fullname = `${prefix}${fname}${mname ? ' ' + mname : ''} ${lname}`.replace(/\s+/g, ' ').trim();

      const enParts = decodeTis620(enNameBytes).split('#').map(s => s.trim());
      const enPrefix = enParts[0] || '';
      const enFname = enParts[1] || '';
      const enLname = enParts[3] || '';
      const enFullname = [enPrefix, enFname, enParts[2], enLname].filter(Boolean).join(' ').trim();

      const birthRawBE = decodeTis620(birthBytes).replace(/\D/g, '');
      const birth = parseBeDateToIso(birthRawBE);
      const age = calcAgeFromIso(birth);

      const gChar = decodeTis620(genderBytes).trim();
      const sex: '1' | '2' | '' = gChar === '1' ? '1' : gChar === '2' ? '2' : '';
      const sexText = sex === '1' ? '\u0e0a\u0e32\u0e22' : sex === '2' ? '\u0e2b\u0e0d\u0e34\u0e07' : '';

      const address = decodeTis620(addrBytes)
        .split('#')
        .map(s => s.trim())
        .filter(Boolean)
        .join(' ');

      const result: ThaiIdCardData = {
        cid,
        prefix,
        fname,
        mname,
        lname,
        fullname,
        enPrefix,
        enFname,
        enLname,
        enFullname,
        birth,
        birthRawBE,
        ageYears: age.years,
        ageMonths: age.months,
        sex,
        sexText,
        address,
        issuer,
        issueDate,
        expireDate,
        atrHex,
        photoDataUrl,
        source: 'webusb',
        readerName: this.state.readerName,
      };

      this.cardAlreadyRead = true;
      this.emitState({
        status: 'card_ready',
        lastCid: cid,
        message: `\u0e2d\u0e48\u0e32\u0e19\u0e1a\u0e31\u0e15\u0e23\u0e2a\u0e33\u0e40\u0e23\u0e47\u0e08: ${fullname}`,
      });
      this.emitCard(result);
      return result;
    } catch (err: any) {
      this.emitState({
        status: this.isConnected() ? 'error' : 'disconnected',
        message: err?.message || '\u0e2d\u0e48\u0e32\u0e19\u0e1a\u0e31\u0e15\u0e23\u0e44\u0e21\u0e48\u0e2a\u0e33\u0e40\u0e23\u0e47\u0e08 \u0e25\u0e2d\u0e07\u0e16\u0e2d\u0e14\u0e41\u0e25\u0e49\u0e27\u0e40\u0e2a\u0e35\u0e22\u0e1a\u0e43\u0e2b\u0e21\u0e48',
      });
      throw err;
    } finally {
      this.busy = false;
    }
  }

  public startWatcher(intervalMs = 900) {
    this.stopWatcher();
    if (!this.isConnected()) return;

    this.pollTimer = setInterval(async () => {
      if (!this.isConnected() || this.busy) return;
      try {
        const slot = await this.getSlotStatus();
        if (slot === 'absent') {
          if (this.cardAlreadyRead || this.state.status === 'card_ready' || this.state.status === 'error') {
            this.cardAlreadyRead = false;
            this.emitState({
              status: 'ready_no_card',
              message: `\u0e1e\u0e23\u0e49\u0e2d\u0e21\u0e2d\u0e48\u0e32\u0e19\u0e1a\u0e31\u0e15\u0e23 (${this.state.readerName}) \u2022 \u0e40\u0e2a\u0e35\u0e22\u0e1a\u0e1a\u0e31\u0e15\u0e23\u0e44\u0e14\u0e49\u0e40\u0e25\u0e22`,
            });
          }
        } else if (!this.cardAlreadyRead) {
          await sleep(220);
          if (!this.isConnected() || this.busy || this.cardAlreadyRead) return;
          try {
            await this.readCard({ readPhoto: false });
          } catch {
            this.cardAlreadyRead = true;
          }
        }
      } catch {}
    }, intervalMs);
  }

  public stopWatcher() {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }
}

export const thaiIdUsb = new WebUsbThaiIdManager();