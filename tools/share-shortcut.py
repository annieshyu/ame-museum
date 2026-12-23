#!/usr/bin/env python3
# 產生 iPhone 捷徑「AME」（還沒簽名）：python3 tools/share-shortcut.py 輸出檔.shortcut
# 產生好的檔案放在 tools/AME-unsigned.shortcut（Ann 的 Mac 沒有 Python，直接下載這份），改了這支程式要重新產生
# 簽名要在 Mac：shortcuts sign --mode anyone --input 輸出檔 --output AME.shortcut
# 捷徑做的事：選資料夾 → 照片轉 JPG（不帶 GPS）逐張傳到 GitHub → 文字轉 HTML 傳上去 → 叫 share.yml 做成草稿
# 登入金鑰不寫在這裡：加入捷徑時會問一次，只存在 Ann 的裝置
import plistlib, sys, uuid

REPO = 'annieshyu/ame-museum'
API = f'https://api.github.com/repos/{REPO}'
FOLDERS = 'https://annieshyu.github.io/ame-museum/preview/share.txt'
A = []  # 所有動作
new = lambda: str(uuid.uuid4()).upper()

def act(name, **p):
    u = new()
    A.append({'WFWorkflowActionIdentifier': 'is.workflow.actions.' + name, 'WFWorkflowActionParameters': {'UUID': u, **p}})
    return u

# ---- 變數的寫法 ----
out = lambda u, n='Result': {'Type': 'ActionOutput', 'OutputUUID': u, 'OutputName': n}
var = lambda n: {'Type': 'Variable', 'VariableName': n}
INPUT = {'Type': 'ExtensionInput'}
tok = lambda v: {'Value': v, 'WFSerializationType': 'WFTextTokenAttachment'}
def txt(*parts):  # 文字和變數混在一起
    s, at = '', {}
    for x in parts:
        if isinstance(x, str): s += x
        else: at['{%d, 1}' % len(s)] = x; s += '\ufffc'
    return {'Value': {'string': s, 'attachmentsByRange': at}, 'WFSerializationType': 'WFTextTokenString'}
def fields(d):
    return {'Value': {'WFDictionaryFieldValueItems': [{'WFItemType': 0, 'WFKey': txt(k), 'WFValue': txt(*v) if isinstance(v, tuple) else txt(v)} for k, v in d.items()]}, 'WFSerializationType': 'WFDictionaryFieldValue'}
def when(v, code, s=None):  # 如果
    g = new()
    p = {'GroupingIdentifier': g, 'WFControlFlowMode': 0, 'WFCondition': code, 'WFInput': {'Type': 'Variable', 'Variable': tok(v)}}
    if s is not None: p['WFConditionalActionString'] = s
    act('conditional', **p)
    return g
end = lambda g: act('conditional', GroupingIdentifier=g, WFControlFlowMode=2)
def each(v):
    g = new(); act('repeat.each', GroupingIdentifier=g, WFControlFlowMode=0, WFInput=tok(v)); return g
done = lambda g: act('repeat.each', GroupingIdentifier=g, WFControlFlowMode=2)

token = act('gettext', WFTextActionText='')  # 第 0 個動作：登入金鑰（加入捷徑時填）
AUTH = {'Authorization': ('Bearer ', out(token, 'Text')), 'Accept': 'application/vnd.github+json'}

def send_blob(v):  # 傳一個檔案，回傳編號；登入失效就說明並停下
    b = act('base64encode', WFEncodeMode='Encode', WFBase64LineBreakMode='None', WFInput=tok(v))
    r = act('downloadurl', WFURL=f'{API}/git/blobs', WFHTTPMethod='POST', ShowHeaders=True, WFHTTPHeaders=fields(AUTH),
            WFHTTPBodyType='JSON', WFJSONValues=fields({'content': (out(b, 'Base64 Encoded'),), 'encoding': 'base64'}))
    sha = act('getvalueforkey', WFGetDictionaryValueType='Value', WFDictionaryKey='sha', WFInput=tok(out(r, 'Contents of URL')))
    g = when(out(sha, 'Dictionary Value'), 101)
    act('alert', WFAlertActionTitle='Not saved', WFAlertActionMessage=txt('Upload failed. ', out(r, 'Contents of URL')), WFAlertActionCancelButtonShown=False)
    act('exit')
    end(g)
    return out(sha, 'Dictionary Value')

# 0. 內容從哪裡來：從 Share 進來就用分享的內容；直接點「AME」就問要選照片還是貼上複製的筆記
g = when(INPUT, 100)
act('setvariable', WFVariableName='Items', WFInput=tok(INPUT))
act('conditional', GroupingIdentifier=g, WFControlFlowMode=1)
m = new()
act('choosefrommenu', GroupingIdentifier=m, WFControlFlowMode=0, WFMenuPrompt='Add from', WFMenuItems=['Photos', 'Copied note'])
act('choosefrommenu', GroupingIdentifier=m, WFControlFlowMode=1, WFMenuItemTitle='Photos')
pick = act('selectphoto', WFSelectMultiplePhotos=True)
act('setvariable', WFVariableName='Items', WFInput=tok(out(pick, 'Photos')))
act('choosefrommenu', GroupingIdentifier=m, WFControlFlowMode=1, WFMenuItemTitle='Copied note')
clip = act('getclipboard')
act('setvariable', WFVariableName='Items', WFInput=tok(out(clip, 'Clipboard')))
act('choosefrommenu', GroupingIdentifier=m, WFControlFlowMode=2)
end(g)

# 1. 選資料夾（名單跟 Studio 一樣）
names = act('downloadurl', WFURL=FOLDERS, WFHTTPMethod='GET')
lines = act('text.split', text=txt(out(names, 'Contents of URL')), WFTextSeparator='New Lines')
folder = act('choosefromlist', WFInput=tok(out(lines, 'Split Text')), WFChooseFromListActionPrompt='Save to')

# 2. 文字：不是照片的項目轉成 HTML
g = each(var('Items'))
kind = act('getitemtype', WFInput=tok(var('Repeat Item')))
a = when(out(kind, 'Type'), 999, 'hoto')
b = when(out(kind, 'Type'), 999, 'mage')
h = act('gethtmlfromrichtext', WFMakeFullDocument=True, WFInput=tok(var('Repeat Item')))
act('appendvariable', WFVariableName='Html', WFInput=tok(out(h, 'HTML from Rich Text')))
end(b); end(a); done(g)

# 3. 照片：記下拍攝日期 → 轉 JPG、拿掉 GPS 等資料 → 傳上去
imgs = act('detect.images', WFInput=tok(var('Items')))
g = each(out(imgs, 'Images'))
taken = act('properties.images', WFContentItemPropertyName='Date Taken', WFInput=tok(var('Repeat Item')))
date = act('format.date', WFDateFormatStyle='Custom', WFDateFormat='yyyy-MM-dd', WFDate=txt(out(taken, 'Date Taken')))
jpg = act('image.convert', WFImageFormat='JPEG', WFImageCompressionQuality=0.9, WFImagePreserveMetadata=False, WFInput=tok(var('Repeat Item')))
sha = send_blob(out(jpg, 'Converted Image'))
line = act('gettext', WFTextActionText=txt(sha, '|', out(date, 'Formatted Date')))
act('appendvariable', WFVariableName='Photos', WFInput=tok(out(line, 'Text')))
done(g)

# 4. 文字傳上去
g = when(var('Html'), 100)
page = act('text.combine', text=tok(var('Html')), WFTextSeparator='New Lines')
sha = send_blob(out(page, 'Combined Text'))
act('setvariable', WFVariableName='HtmlId', WFInput=tok(sha))
end(g)

# 5. 請 GitHub 做成草稿
pics = act('text.combine', text=tok(var('Photos')), WFTextSeparator='Custom', WFTextCustomSeparator=',')
body = act('gettext', WFTextActionText=txt('{"ref":"main","inputs":{"folder":"', out(folder, 'Chosen Item'), '","html":"', var('HtmlId'), '","photos":"', out(pics, 'Combined Text'), '"}}'))
r = act('downloadurl', WFURL=f'{API}/actions/workflows/share.yml/dispatches', WFHTTPMethod='POST', ShowHeaders=True,
        WFHTTPHeaders=fields({**AUTH, 'Content-Type': 'application/json'}), WFHTTPBodyType='File', WFRequestVariable=tok(out(body, 'Text')))
g = when(out(r, 'Contents of URL'), 99, '"message"')
act('alert', WFAlertActionTitle='Not saved', WFAlertActionMessage=txt(out(r, 'Contents of URL')), WFAlertActionCancelButtonShown=False)
act('exit')
end(g)
act('alert', WFAlertActionTitle='Sent', WFAlertActionMessage='The draft appears in Studio in about 3 minutes.', WFAlertActionCancelButtonShown=False)

plist = {
    'WFWorkflowActions': A,
    'WFWorkflowClientVersion': '2700.0.4', 'WFWorkflowMinimumClientVersion': 900, 'WFWorkflowMinimumClientVersionString': '900',
    'WFWorkflowIcon': {'WFWorkflowIconGlyphNumber': 59836, 'WFWorkflowIconStartColor': 946986751},
    'WFWorkflowName': 'AME', 'WFWorkflowHasOutputFallback': False, 'WFWorkflowHasShortcutInputVariables': True,
    'WFWorkflowImportQuestions': [{'ActionIndex': 0, 'Category': 'Parameter', 'ParameterKey': 'WFTextActionText', 'DefaultValue': '', 'Text': 'Paste your GitHub token'}],
    'WFWorkflowInputContentItemClasses': ['WFImageContentItem', 'WFRichTextContentItem', 'WFStringContentItem', 'WFGenericFileContentItem', 'WFURLContentItem'],
    'WFQuickActionSurfaces': [], 'WFWorkflowOutputContentItemClasses': [], 'WFWorkflowTypes': ['ActionExtension'],
}
with open(sys.argv[1], 'wb') as f: plistlib.dump(plist, f, fmt=plistlib.FMT_XML)
print('動作', len(A), '個')
