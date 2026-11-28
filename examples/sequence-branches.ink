@startuml
title Parcel pickup
Locker -> Dispatcher: Request release
alt Code approved
  Dispatcher --> Locker: Open the bay
else Retry required
  loop While retries remain
    Locker -> Dispatcher: Send new code
    Dispatcher --> Locker: Check response
  end
else Desk review required
  Dispatcher --> Locker: Hold the parcel
end
@enduml
