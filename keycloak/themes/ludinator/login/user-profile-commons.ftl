<#-- Fields of the user profile (création de compte, compléter le profil), rewritten from the Keycloak 26.4 base
     user-profile-commons.ftl with the design-system field brick. First and last name come first (spec order:
     Prénom, Nom, E-mail…); every other attribute keeps the realm order. -->
<#import "template.ftl" as layout>

<#macro userProfileFormFields>
	<#assign nameFirst = ["firstName", "lastName"]>
	<#assign attributes = profile.attributes?filter(a -> nameFirst?seq_contains(a.name)) + profile.attributes?filter(a -> !nameFirst?seq_contains(a.name))>
	<#assign currentGroup = "">

	<#list attributes as attribute>
		<#if attribute.name == 'locale' && realm.internationalizationEnabled && locale.currentLanguageTag?has_content>
			<input type="hidden" id="${attribute.name}" name="${attribute.name}" value="${locale.currentLanguageTag}"/>
		<#else>
			<#assign group = (attribute.group)!"">
			<#if group != currentGroup>
				<#assign currentGroup = group>
				<#if currentGroup != "">
					<div class="kc-login__group"<#list group.html5DataAnnotations as key, value> data-${key}="${value}"</#list>>
						<#assign groupDisplayHeader = group.displayHeader!"">
						<p id="header-${group.name}" class="ds-field__label"><#if groupDisplayHeader != "">${advancedMsg(groupDisplayHeader)}<#else>${group.name!""}</#if></p>
						<#assign groupDisplayDescription = group.displayDescription!"">
						<#if groupDisplayDescription != "">
							<p id="description-${group.name}" class="ds-field__hint">${advancedMsg(groupDisplayDescription)}</p>
						</#if>
					</div>
				</#if>
			</#if>

			<#nested "beforeField" attribute>
			<div class="ds-field">
				<label for="${attribute.name}" class="ds-field__label">${advancedMsg(attribute.displayName!'')}</label>
				<#if attribute.annotations.inputHelperTextBefore??>
					<p class="ds-field__hint" id="form-help-text-before-${attribute.name}">${kcSanitize(advancedMsg(attribute.annotations.inputHelperTextBefore))?no_esc}</p>
				</#if>
				<@inputFieldByType attribute=attribute/>
				<@layout.fieldError id="input-error-${attribute.name}" text=messagesPerField.get('${attribute.name}')/>
				<#if attribute.annotations.inputHelperTextAfter??>
					<p class="ds-field__hint" id="form-help-text-after-${attribute.name}">${kcSanitize(advancedMsg(attribute.annotations.inputHelperTextAfter))?no_esc}</p>
				</#if>
			</div>
			<#nested "afterField" attribute>
		</#if>
	</#list>

	<#list profile.html5DataAnnotations?keys as key>
		<script type="module" src="${url.resourcesPath}/js/${key}.js"></script>
	</#list>
</#macro>

<#macro describedBy attribute>${"input-error-" + attribute.name
	+ (attribute.annotations.inputHelperTextBefore??)?then(" form-help-text-before-" + attribute.name, "")
	+ (attribute.annotations.inputHelperTextAfter??)?then(" form-help-text-after-" + attribute.name, "")}</#macro>

<#macro inputFieldByType attribute>
	<#switch attribute.annotations.inputType!''>
	<#case 'textarea'>
		<@textareaTag attribute=attribute/>
		<#break>
	<#case 'select'>
	<#case 'multiselect'>
		<@selectTag attribute=attribute/>
		<#break>
	<#case 'select-radiobuttons'>
	<#case 'multiselect-checkboxes'>
		<@inputTagSelects attribute=attribute/>
		<#break>
	<#default>
		<#if attribute.multivalued && attribute.values?has_content>
			<#list attribute.values as value>
				<@inputTag attribute=attribute value=value!''/>
			</#list>
		<#else>
			<@inputTag attribute=attribute value=attribute.value!''/>
		</#if>
	</#switch>
</#macro>

<#macro inputTag attribute value>
	<input type="<@inputTagType attribute=attribute/>" id="${attribute.name}" name="${attribute.name}" value="${(value!'')}" class="ds-field__input"
		aria-describedby="<@describedBy attribute=attribute/>"
		<#if messagesPerField.existsError('${attribute.name}')>aria-invalid="true"</#if>
		<#if attribute.required>aria-required="true"</#if>
		<#if attribute.readOnly>disabled</#if>
		<#if attribute.autocomplete??>autocomplete="${attribute.autocomplete}"</#if>
		<#if attribute.annotations.inputTypePlaceholder??>placeholder="${advancedMsg(attribute.annotations.inputTypePlaceholder)}"</#if>
		<#if attribute.annotations.inputTypePattern??>pattern="${attribute.annotations.inputTypePattern}"</#if>
		<#if attribute.annotations.inputTypeSize??>size="${attribute.annotations.inputTypeSize}"</#if>
		<#if attribute.annotations.inputTypeMaxlength??>maxlength="${attribute.annotations.inputTypeMaxlength}"</#if>
		<#if attribute.annotations.inputTypeMinlength??>minlength="${attribute.annotations.inputTypeMinlength}"</#if>
		<#if attribute.annotations.inputTypeMax??>max="${attribute.annotations.inputTypeMax}"</#if>
		<#if attribute.annotations.inputTypeMin??>min="${attribute.annotations.inputTypeMin}"</#if>
		<#if attribute.annotations.inputTypeStep??>step="${attribute.annotations.inputTypeStep}"</#if>
		<#list attribute.html5DataAnnotations as key, value>
			data-${key}="${value}"
		</#list>
	/>
</#macro>

<#macro inputTagType attribute><#assign declaredType = attribute.annotations.inputType!'text'>${declaredType?starts_with("html5-")?then(declaredType[6..], declaredType)}</#macro>

<#macro textareaTag attribute>
	<textarea id="${attribute.name}" name="${attribute.name}" class="ds-field__input"
		aria-describedby="<@describedBy attribute=attribute/>"
		<#if messagesPerField.existsError('${attribute.name}')>aria-invalid="true"</#if>
		<#if attribute.required>aria-required="true"</#if>
		<#if attribute.readOnly>disabled</#if>
		<#if attribute.annotations.inputTypeCols??>cols="${attribute.annotations.inputTypeCols}"</#if>
		<#if attribute.annotations.inputTypeRows??>rows="${attribute.annotations.inputTypeRows}"</#if>
		<#if attribute.annotations.inputTypeMaxlength??>maxlength="${attribute.annotations.inputTypeMaxlength}"</#if>
	>${(attribute.value!'')}</textarea>
</#macro>

<#macro options attribute><#compress>
	<#if attribute.annotations.inputOptionsFromValidation?? && attribute.validators[attribute.annotations.inputOptionsFromValidation]?? && attribute.validators[attribute.annotations.inputOptionsFromValidation].options??>
		<#assign attributeOptions = attribute.validators[attribute.annotations.inputOptionsFromValidation].options>
	<#elseif attribute.validators.options?? && attribute.validators.options.options??>
		<#assign attributeOptions = attribute.validators.options.options>
	<#else>
		<#assign attributeOptions = []>
	</#if>
</#compress></#macro>

<#macro selectTag attribute>
	<@options attribute=attribute/>
	<select id="${attribute.name}" name="${attribute.name}" class="ds-field__input"
		aria-describedby="<@describedBy attribute=attribute/>"
		<#if messagesPerField.existsError('${attribute.name}')>aria-invalid="true"</#if>
		<#if attribute.required>aria-required="true"</#if>
		<#if attribute.readOnly>disabled</#if>
		<#if attribute.annotations.inputType == 'multiselect'>multiple</#if>
		<#if attribute.annotations.inputTypeSize??>size="${attribute.annotations.inputTypeSize}"</#if>
	>
	<#if attribute.annotations.inputType == 'select'>
		<option value=""></option>
	</#if>
	<#list attributeOptions as option>
		<option value="${option}" <#if attribute.values?seq_contains(option)>selected</#if>><@selectOptionLabelText attribute=attribute option=option/></option>
	</#list>
	</select>
</#macro>

<#macro inputTagSelects attribute>
	<@options attribute=attribute/>
	<#assign inputType = (attribute.annotations.inputType == 'select-radiobuttons')?then('radio', 'checkbox')>
	<#list attributeOptions as option>
		<div class="kc-login__option">
			<input type="${inputType}" id="${attribute.name}-${option}" name="${attribute.name}" value="${option}"
				<#if messagesPerField.existsError('${attribute.name}')>aria-invalid="true"</#if>
				<#if attribute.readOnly>disabled</#if>
				<#if attribute.values?seq_contains(option)>checked</#if>
			/>
			<label for="${attribute.name}-${option}"><@selectOptionLabelText attribute=attribute option=option/></label>
		</div>
	</#list>
</#macro>

<#macro selectOptionLabelText attribute option>
	<#compress>
	<#if attribute.annotations.inputOptionLabels??>
		${advancedMsg(attribute.annotations.inputOptionLabels[option]!option)}
	<#else>
		<#if attribute.annotations.inputOptionLabelsI18nPrefix??>
			${msg(attribute.annotations.inputOptionLabelsI18nPrefix + '.' + option)}
		<#else>
			${option}
		</#if>
	</#if>
	</#compress>
</#macro>
