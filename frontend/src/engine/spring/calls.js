// The calls that a test may write without a class in front of them, by the library that has them.
// They stand on their own, as the project to take home needs them without the rest of the engine.
export const ASSERTIONS = ['assertEquals', 'assertNotEquals', 'assertTrue', 'assertFalse', 'assertNull', 'assertNotNull', 'assertSame', 'assertNotSame', 'assertArrayEquals', 'assertIterableEquals', 'assertInstanceOf', 'assertThrows', 'assertThrowsExactly', 'assertDoesNotThrow', 'assertAll', 'assertTimeout', 'fail']
export const MATCHERS = [
  'any', 'anyString', 'anyInt', 'anyLong', 'anyDouble', 'anyBoolean', 'anyList', 'anySet', 'anyMap', 'anyCollection', 'eq', 'same', 'argThat', 'intThat', 'longThat', 'isNull', 'isNotNull', 'notNull', 'startsWith', 'endsWith', 'contains', 'matches',
]
export const MOCK_CALLS = [
  'mock', 'spy', 'when', 'verify', 'verifyNoInteractions', 'verifyNoMoreInteractions', 'times', 'never', 'only', 'atLeast', 'atLeastOnce', 'atMost', 'atMostOnce', 'doReturn', 'doThrow', 'doNothing', 'doAnswer', 'doCallRealMethod', 'inOrder', 'reset', 'clearInvocations', 'lenient',
  ...MATCHERS,
]
export const VERBS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options']
export const SENDS = [...VERBS, 'request']
export const LOOKS = ['status', 'content', 'header', 'cookie', 'jsonPath', 'redirectedUrl']
export const WITH = ['user', 'csrf', 'httpBasic', 'anonymous']
export const MVC_CALLS = [...SENDS, ...LOOKS, 'print', ...WITH]
export const THAT_CALLS = ['assertThat', 'assertThatThrownBy', 'assertThatCode', 'tuple', 'within']
