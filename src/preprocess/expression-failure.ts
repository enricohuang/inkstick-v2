export class ExpressionFailure extends Error {
  constructor(message: string, readonly offset: number, readonly limit = false, readonly hint?: string) {
    super(message);
  }
}
