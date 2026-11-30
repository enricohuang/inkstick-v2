title Inspect a signed receipt
<style>
class {
  Shadowing 6
  .signed {
    Shadowing 0
  }
}
</style>
class Receipt {
  reference: Text
}
class Archive <<signed>>
Receipt ..> Archive : file the signed receipt
