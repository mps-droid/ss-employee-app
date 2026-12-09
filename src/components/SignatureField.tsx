import React, { useReducer, useRef, useState, type RefObject } from 'react';
import {
  Image,
  PanResponder,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Eraser, PenLine } from './icons';
import { colors, radius, space } from '../theme';
import { notify } from '../utils/feedback';
import AppText from './AppText';
import Button from './Button';
import Sheet from './Sheet';

const PAD_HEIGHT = 200;

const round = (n: number) => Math.round(n * 10) / 10;

interface Point {
  x: number;
  y: number;
}

// Smooths a stroke through the midpoints of its points; a single tap leaves a dot.
const toPath = (points: Point[]) => {
  const [first] = points;
  if (points.length === 1) {
    return `M${first.x} ${first.y} l0.1 0.1`;
  }
  let d = `M${first.x} ${first.y}`;
  for (let i = 1; i < points.length - 1; i += 1) {
    const point = points[i];
    const next = points[i + 1];
    d += ` Q${point.x} ${point.y} ${round((point.x + next.x) / 2)} ${round(
      (point.y + next.y) / 2,
    )}`;
  }
  const last = points[points.length - 1];
  return `${d} L${last.x} ${last.y}`;
};

interface PadProps {
  strokes: RefObject<Point[][]>;
  svgRef: RefObject<Svg | null>;
}

/** The drawing box. The parent reads the picture through `svgRef` and the strokes. */
function Pad({ strokes, svgRef }: PadProps) {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const pointAt = (event: GestureResponderEvent): Point => ({
    x: round(event.nativeEvent.locationX),
    y: round(event.nativeEvent.locationY),
  });

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: event => {
        strokes.current = [...strokes.current, [pointAt(event)]];
        redraw();
      },
      onPanResponderMove: event => {
        const stroke = strokes.current[strokes.current.length - 1];
        if (stroke) {
          stroke.push(pointAt(event));
          redraw();
        }
      },
    }),
  ).current;

  return (
    <View
      style={styles.pad}
      accessibilityLabel="Signature box. Sign here with your finger."
      {...responder.panHandlers}
    >
      <View style={styles.line} pointerEvents="none" />
      <Svg
        ref={svgRef}
        width="100%"
        height="100%"
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
      >
        {strokes.current.map((points, index) => (
          <Path
            key={index}
            d={toPath(points)}
            stroke={colors.foreground}
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        ))}
      </Svg>
    </View>
  );
}

export interface SignatureFieldProps {
  value?: string | null;
  onChange: (dataUrl: string) => void;
  error?: string | null;
  label?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * The signature of Social Sanitation's representative, printed on a service request or
 * contract. Shows the signature, or a button that opens a box to sign in with a finger.
 * `value` and `onChange` carry it as a PNG data URL (data:image/png;base64,…), the form
 * the server takes.
 */
export default function SignatureField({
  value,
  onChange,
  error,
  label = 'Social Sanitation representative’s signature',
  style,
}: SignatureFieldProps) {
  const [open, setOpen] = useState(false);
  const [padKey, setPadKey] = useState(0);
  const [problem, setProblem] = useState('');
  const strokes = useRef<Point[][]>([]);
  const svgRef = useRef<Svg>(null);

  const start = () => {
    strokes.current = [];
    setPadKey(key => key + 1);
    setProblem('');
    setOpen(true);
  };

  const clear = () => {
    strokes.current = [];
    setPadKey(key => key + 1);
  };

  const save = () => {
    if (!strokes.current.length) {
      setProblem('Sign in the box first.');
      return;
    }
    const svg = svgRef.current;
    if (!svg?.toDataURL) {
      notify.error('Could not save the signature. Try again.');
      return;
    }
    svg.toDataURL(base64 => {
      if (!base64) {
        notify.error('Could not save the signature. Try again.');
        return;
      }
      onChange(`data:image/png;base64,${String(base64).replace(/\s+/g, '')}`);
      setOpen(false);
    });
  };

  return (
    <View style={[styles.field, style]}>
      <AppText variant="label">{label}</AppText>
      {value ? (
        <View style={styles.preview}>
          <Image
            source={{ uri: value }}
            style={styles.image}
            resizeMode="contain"
            accessibilityLabel="Your signature"
          />
        </View>
      ) : null}
      <Button
        title={value ? 'Sign again' : 'Sign'}
        icon={PenLine}
        variant={value ? 'outline' : 'primary'}
        onPress={start}
      />
      {error ? (
        <AppText variant="small" color={colors.destructive}>
          {error}
        </AppText>
      ) : null}

      <Sheet
        visible={open}
        title="Sign here"
        onClose={() => setOpen(false)}
        scroll={false}
        footer={
          <>
            <Button title="Use this signature" onPress={save} />
            <Button
              title="Clear"
              icon={Eraser}
              variant="outline"
              onPress={clear}
            />
          </>
        }
      >
        <AppText variant="small">Sign with your finger inside the box.</AppText>
        <Pad key={padKey} strokes={strokes} svgRef={svgRef} />
        {problem ? (
          <AppText variant="small" color={colors.destructive}>
            {problem}
          </AppText>
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.xs },
  preview: {
    height: 120,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    padding: space.xs,
  },
  image: { flex: 1 },
  pad: {
    height: PAD_HEIGHT,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    overflow: 'hidden',
  },
  line: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    bottom: space.xxl,
    height: 1,
    backgroundColor: colors.border,
  },
});
