import React, {useMemo} from 'react';
import {NumberInput} from '@astryxdesign/core/NumberInput';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {Slider} from '@astryxdesign/core/Slider';
import {renderToString} from 'katex';

export function Choice({label, value, options, onChange}) {
  return <SegmentedControl label={label} value={value} onChange={onChange}>
    {options.map(([id, name]) => <SegmentedControlItem key={id} value={id} label={name} />)}
  </SegmentedControl>;
}

export function AngleField({label, value, range, onChange}) {
  const [min, max] = range;
  return <div className="angle-field">
    <Slider label={label} value={value} onChange={onChange} min={min} max={max} step={1} valueDisplay="none" />
    <NumberInput label={label + ' 직접 입력'} isLabelHidden value={value} onChange={onChange} min={min} max={max}
      width="5rem" units="°" isIntegerOnly isWheelEnabled={false} />
  </div>;
}

export function Equation({tex}) {
  const markup = useMemo(() => ({__html: renderToString(tex, {displayMode: true})}), [tex]);
  return <div className="formula" dangerouslySetInnerHTML={markup} />;
}
