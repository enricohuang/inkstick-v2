@startuml
title
  Shipping register%right_align()Closing check
  Receipt attached
end title
left header
  Operations%n()North desk
end header
legend top left
  Literal \r explains a source spelling
  Review note%n()See the next entry
  <code>
  if verified
    emit%n()ledger%tab()slot
  </code>
end legend
class Dispatch
class Register
Dispatch --> Register : returns
@enduml
