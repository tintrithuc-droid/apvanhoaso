export class LoiApi extends Error {
  constructor(public readonly status: number, public readonly ma: string, thongBao: string) {
    super(thongBao);
  }
}
