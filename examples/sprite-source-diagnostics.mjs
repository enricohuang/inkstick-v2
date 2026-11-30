import { validate } from '@inkstick/core';

const source = `@startuml
sprite $seal {
  0F0
  FFF
}
title
Seal inspection
Expected <$seal> and observed <$Seal>
end title
class Parcel
@enduml`;
const result = validate(source);
console.log(JSON.stringify(result.diagnostics.map(({ code, path, location, textLocation }) => ({
  code, path, location, textLocation,
})), null, 2));
