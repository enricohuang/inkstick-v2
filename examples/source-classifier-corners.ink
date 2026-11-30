title Inspect an archived receipt
<style>
class {
  RoundCorner 36
  BackgroundColor LightBlue
  .filed {
    RoundCorner 0
  }
}
</style>
class Receipt {
  reference: Text
}
class Archive <<filed>>
Receipt ..> Archive : store the receipt
