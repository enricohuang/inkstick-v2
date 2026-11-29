@startuml
annotation "Receipt rule" as Rule {
  approves(): Boolean
}
protocol "Archive reader" as Reader {
  + find(): Receipt
}
record "Archived receipt" as Receipt {
  + reference: String
}
class Register
Register ..> Reader : find a record
Reader ..> Receipt : return the receipt
Register ..> Rule : apply the rule
@enduml
