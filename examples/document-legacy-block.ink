skinparam title {
  BackgroundColor Ivory
  BorderColor #34566d
  BorderThickness 2
}
skinparam {
  legendBackgroundColor AliceBlue|White
  legendBorderColor #3e7180
}
title Shipment handoff
legend Verify the seal when the receiver takes possession.
class Shipment
class Receiver
Shipment -- Receiver
